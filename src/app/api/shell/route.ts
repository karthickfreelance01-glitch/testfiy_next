import { Op } from "sequelize";
import { api } from "@/lib/api";
import { db } from "@/models";
import { listForUser } from "@/services/notification.service";
import { publicSettings } from "@/services/public.service";

/** Data for the dashboard chrome: institution, notification bell, sidebar badges and quick links. */
export const GET = api(
  async ({ user, student }) => {
    const { Student, ExamSession, Payment, Result } = db();
    const [institution, notes] = await Promise.all([publicSettings(), listForUser(user!.id, 6)]);
    const notifications = notes.items.map((n) => ({ id: n.id, title: n.title, message: n.message, icon: n.icon, tone: n.tone, link: n.link, readAt: n.readAt, createdAt: n.createdAt }));

    if (user!.isAdmin) {
      const [pendingRegistrations, liveSessions] = await Promise.all([
        Student.count({ where: { paymentStatus: "paid", registrationStatus: "submitted" } }),
        ExamSession.count({ where: { status: { [Op.in]: ["live", "stopped"] } } }),
      ]);
      return { institution, unread: notes.unread, notifications, badges: { pendingRegistrations, liveSessions } };
    }

    const s = student!;
    const [live, invoice, result] = await Promise.all([
      s.batchId ? ExamSession.findOne({ where: { batchId: s.batchId, status: { [Op.in]: ["live", "stopped"] } } }) : null,
      Payment.findOne({ where: { studentId: s.id, status: { [Op.in]: ["captured", "refunded"] }, invoiceNo: { [Op.ne]: null } }, order: [["paidAt", "DESC"]] }),
      Result.findOne({
        where: { studentId: s.id },
        include: [{ model: ExamSession, as: "session", where: { resultStatus: "published" }, required: true }],
        order: [["createdAt", "DESC"]],
      }),
    ]);
    return {
      institution,
      unread: notes.unread,
      notifications,
      badges: { liveSessionId: live?.id ?? null },
      links: { invoice: invoice?.invoiceNo ?? null, scorecard: result?.id ?? null },
    };
  },
  { auth: "user", allowPending: true }
);
