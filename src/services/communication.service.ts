import "server-only";
import { Op } from "sequelize";
import type { z } from "zod";
import { badRequest, notFound } from "@/lib/errors";
import { db, type User } from "@/models";
import type { bulkEmailSchema, emailTemplateSchema, sendNotificationSchema } from "@/validations/admin";
import { audit } from "./audit.service";
import { renderTemplate, sendEmail } from "./email.service";
import { notifyUsers, studentsForAudience } from "./notification.service";
import { getSetting } from "./settings.service";

/** Admin communication: dashboard notifications, bulk email, templates and delivery logs. */

const TYPE_STYLE: Record<string, { icon: string; tone: string; link: string }> = {
  "exam.scheduled": { icon: "calendar-clock", tone: "teal", link: "/student/exams" },
  "exam.reminder": { icon: "alarm-clock", tone: "gold", link: "/student/exams" },
  "result.published": { icon: "trophy", tone: "violet", link: "/student/results" },
  general: { icon: "megaphone", tone: "navy", link: "/student/notifications" },
};

export async function sendNotification(admin: User, input: z.infer<typeof sendNotificationSchema>, ip: string) {
  if (input.audience === "batch" && !input.batchId) throw badRequest("Choose a batch.", { batchId: "Required" });
  if (!input.dashboard && !input.email) throw badRequest("Choose dashboard, email or both.");
  const students = await studentsForAudience(input.audience, input.batchId);
  const style = TYPE_STYLE[input.type] ?? TYPE_STYLE.general;
  if (input.dashboard) {
    await notifyUsers(students.map((s) => s.userId), { type: input.type, title: input.title, message: input.message, ...style });
  }
  if (input.email) {
    for (const s of students) {
      void sendEmail({ to: s.user!.email, subject: input.title, text: `Dear ${s.user!.name},\n\n${input.message}\n\nRegards,\nExamination Cell`, templateName: "Announcement" }).catch(() => {});
    }
  }
  await audit({ action: "notification.sent", message: `Notification "${input.title}" sent to ${students.length} student(s)`, actor: admin, meta: { audience: input.audience, batchId: input.batchId, email: input.email }, ip });
  return { recipients: students.length };
}

export async function audienceCounts() {
  const { Student: S, Batch } = db();
  const batches = await Batch.findAll({ order: [["code", "ASC"]] });
  const [all, paid, pending, perBatch] = await Promise.all([
    S.count(),
    S.count({ where: { paymentStatus: "paid" } }),
    S.count({ where: { paymentStatus: { [Op.in]: ["pending", "failed"] } } }),
    Promise.all(batches.map((b) => S.count({ where: { batchId: b.id } }))),
  ]);
  return { all, paid, pending, batches: batches.map((b, i) => ({ id: b.id, code: b.code, name: b.name, count: perBatch[i] })) };
}

// -------------------------------------------------------------- bulk email
export async function sendBulkEmail(admin: User, input: z.infer<typeof bulkEmailSchema>, ip: string) {
  if (input.audience === "batch" && !input.batchId) throw badRequest("Choose a batch.", { batchId: "Required" });
  const students = await studentsForAudience(input.audience, input.batchId);
  const inst = await getSetting("institution");
  const tpl = input.templateKey ? await db().EmailTemplate.findOne({ where: { key: input.templateKey } }) : null;
  for (const s of students) {
    const vars = { name: s.user!.name, reg_no: s.regNo, institution: inst.name };
    void sendEmail({
      to: s.user!.email,
      subject: renderTemplate(input.subject, vars),
      text: renderTemplate(input.message, vars),
      templateKey: tpl?.key ?? null,
      templateName: tpl?.name ?? "Bulk email",
    }).catch(() => {});
  }
  await audit({ action: "email.bulk", message: `Bulk email "${input.subject}" queued for ${students.length} recipient(s)`, actor: admin, ip });
  return { queued: students.length };
}

// --------------------------------------------------------------- templates
export async function listTemplates() {
  return db().EmailTemplate.findAll({ order: [["id", "ASC"]] });
}

export async function updateTemplate(admin: User, id: number, input: z.infer<typeof emailTemplateSchema>, ip: string) {
  const tpl = await db().EmailTemplate.findByPk(id);
  if (!tpl) throw notFound("Email template");
  await tpl.update(input);
  await audit({ action: "email.template_updated", message: `Email template ${tpl.key} updated`, actor: admin, entityType: "email_template", entityId: id, ip });
  return tpl;
}

export async function sendTestTemplate(admin: User, id: number) {
  const tpl = await db().EmailTemplate.findByPk(id);
  if (!tpl) throw notFound("Email template");
  const inst = await getSetting("institution");
  const sample = {
    name: admin.name,
    reg_no: "NMX26-00000",
    amount: "₹1,499",
    txn_id: "pay_TEST000000",
    invoice_no: "INV-0000-0000",
    exam_title: "NEET Model Examination (test)",
    date: "01 Jan 2027",
    link: "https://example.invalid/test-link",
    institution: inst.name,
  };
  await sendEmail({ to: admin.email, subject: `[Test] ${renderTemplate(tpl.subject, sample)}`, text: renderTemplate(tpl.body, sample), templateKey: tpl.key, templateName: tpl.name });
  return { to: admin.email };
}

export async function sendTestSmtp(admin: User) {
  const { name } = await getSetting("institution");
  await sendEmail({
    to: admin.email,
    subject: `${name}: your email settings are working`,
    text: `Hello ${admin.name},\n\nThis message confirms that the ${name} portal can send email. Registration details, password links and examination notices are sent from this address.\n\nYou do not need to do anything.`,
    templateName: "SMTP test",
  });
  return { to: admin.email };
}

// ------------------------------------------------------------------- logs
export async function emailLogs(q: { page: number; pageSize: number; q: string; status?: string }) {
  const { EmailLog } = db();
  const where: Record<string | symbol, unknown> = {};
  if (q.status && q.status !== "all") where.status = q.status;
  if (q.q) where[Op.or] = [{ recipient: { [Op.iLike]: `%${q.q}%` } }, { subject: { [Op.iLike]: `%${q.q}%` } }];
  const since = new Date(Date.now() - 30 * 864e5);
  const [{ rows, count }, sent30, delivered30, queued, bounced] = await Promise.all([
    EmailLog.findAndCountAll({ where, order: [["createdAt", "DESC"]], limit: q.pageSize, offset: (q.page - 1) * q.pageSize }),
    EmailLog.count({ where: { createdAt: { [Op.gte]: since }, status: { [Op.in]: ["sent", "delivered", "opened", "bounced"] } } }),
    EmailLog.count({ where: { createdAt: { [Op.gte]: since }, status: { [Op.in]: ["sent", "delivered", "opened"] } } }),
    EmailLog.count({ where: { status: "queued" } }),
    EmailLog.count({ where: { status: { [Op.in]: ["bounced", "failed"] } } }),
  ]);
  return {
    rows: rows.map((l) => ({ id: l.id, recipient: l.recipient, templateName: l.templateName, subject: l.subject, status: l.status, error: l.error, sentAt: l.sentAt, createdAt: l.createdAt })),
    total: count,
    stats: { sent30, deliveredRate: sent30 ? Math.round((delivered30 / sent30) * 1000) / 10 : null, queued, bounced },
  };
}
