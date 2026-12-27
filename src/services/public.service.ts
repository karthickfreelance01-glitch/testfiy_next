import "server-only";
import { Op } from "sequelize";
import type { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/models";
import type { contactSchema } from "@/validations/admin";
import { audit } from "./audit.service";
import { examTotals } from "./exam.service";
import { notifyAdmins } from "./notification.service";
import { getSetting } from "./settings.service";

/** Data for the public site (home, register) and the contact form. */

export async function publicSettings() {
  const [inst, site] = await Promise.all([getSetting("institution"), getSetting("website")]);
  return {
    social: site.social,
    name: inst.name,
    shortName: inst.shortName,
    tagline: inst.tagline,
    portalTitle: inst.portalTitle,
    email: inst.email,
    phone: inst.phone,
    address: inst.address,
    announcement: inst.announcement,
    logoUrl: inst.logoPath ? `/api/files/${inst.logoPath}` : null,
  };
}

export async function listPlans() {
  const plans = await db().Plan.findAll({ where: { isActive: true }, order: [["sortOrder", "ASC"]] });
  return plans.map((p) => ({
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    price: Number(p.price),
    examsIncluded: p.examsIncluded,
    features: p.features,
    isFeatured: p.isFeatured,
    validUntil: p.validUntil,
  }));
}

/** Upcoming sessions open for registration (home page and the register form). */
export async function upcomingSessions() {
  const { ExamSession: ES, Exam, ExamSubject, Batch, Subject, Student } = db();
  const rows = await ES.findAll({
    where: { status: { [Op.in]: ["scheduled", "live", "draft"] } },
    include: [
      { model: Exam, as: "exam", include: [{ model: ExamSubject, as: "subjects", include: [{ model: Subject, as: "subject" }] }] },
      { model: Batch, as: "batch" },
    ],
    order: [["scheduledDate", "ASC"]],
  });
  const batchIds = [...new Set(rows.map((r) => r.batchId))];
  const counts = batchIds.length
    ? ((await Student.count({ where: { batchId: { [Op.in]: batchIds } }, group: ["batchId"] })) as unknown as { batchId: number; count: number }[])
    : [];
  return rows.map((s) => ({
    id: s.id,
    exam: {
      code: s.exam!.code,
      title: s.exam!.title,
      durationMinutes: s.exam!.durationMinutes,
      syllabus: s.exam!.syllabus,
      positiveMarks: Number(s.exam!.positiveMarks),
      negativeMarks: Number(s.exam!.negativeMarks),
      subjects: (s.exam!.subjects ?? []).map((x) => ({ code: x.subject?.code ?? "", name: x.subject?.shortName ?? x.subject?.name ?? "", questionCount: x.questionCount })),
      ...examTotals(s.exam!),
    },
    batch: {
      code: s.batch!.code,
      name: s.batch!.name,
      capacity: s.batch!.capacity,
      enrolled: Number(counts.find((c) => c.batchId === s.batchId)?.count ?? 0),
    },
    scheduledDate: s.scheduledDate,
    startTime: s.startTime,
    endTime: s.endTime,
    status: s.status,
    registrationOpen: s.registrationOpen && s.status !== "live",
  }));
}

/** Real database counts, unless the administrator has set a figure. */
async function siteStats() {
  const site = await getSetting("website");
  if (!site.showStats) return null;
  const { Student, Question, ExamSession, Result } = db();
  const [students, questions, exams, assessments] = await Promise.all([
    Student.count(),
    Question.count({ where: { status: "active" } }),
    ExamSession.count({ distinct: true, col: "examId", where: { status: { [Op.ne]: "draft" } } }),
    Result.count(),
  ]);
  const live = { students, questions, exams, assessments };
  return Object.fromEntries(Object.entries(live).map(([k, v]) => [k, site.stats[k as keyof typeof live] ?? v])) as typeof live;
}

async function approvedTestimonials() {
  const site = await getSetting("website");
  return site.testimonials
    .filter((t) => t.approved)
    .map((t) => ({ name: t.name, exam: t.exam, review: t.review, photoUrl: t.photoPath ? `/api/files/${t.photoPath}` : null }));
}

export async function homeData() {
  const [institution, plans, sessions, stats, testimonials] = await Promise.all([publicSettings(), listPlans(), upcomingSessions(), siteStats(), approvedTestimonials()]);
  return { institution, plans, sessions, stats, testimonials };
}

export async function submitContact(input: z.infer<typeof contactSchema>, ip: string) {
  rateLimit(`contact:${ip}`, 5, 10 * 60_000);
  const msg = await db().ContactMessage.create({ ...input, status: "new" });
  await notifyAdmins({ type: "contact.new", title: "New enquiry", message: `${input.name} (${input.mobile}): ${input.message.slice(0, 120)}`, icon: "message-square", tone: "teal", link: "/admin/notifications" });
  await audit({ action: "contact.received", message: `Enquiry from ${input.name}`, entityType: "contact", entityId: msg.id, ip });
  return { id: msg.id };
}
