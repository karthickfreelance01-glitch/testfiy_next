import "server-only";
import { Op, type Transaction, type WhereOptions } from "sequelize";
import { db } from "@/models";
import { ADMIN_ROLES } from "@/models/user";
import type { Student } from "@/models";

/** In-app (dashboard) notifications for students and admins. */

export interface NotificationInput {
  type: string;
  title: string;
  message: string;
  icon?: string;
  tone?: string;
  link?: string | null;
}

export async function notifyUsers(userIds: number[], n: NotificationInput, transaction?: Transaction) {
  if (!userIds.length) return 0;
  await db().Notification.bulkCreate(
    userIds.map((userId) => ({
      userId,
      type: n.type,
      title: n.title,
      message: n.message,
      icon: n.icon ?? null,
      tone: n.tone ?? null,
      link: n.link ?? null,
      readAt: null,
    })),
    { transaction }
  );
  return userIds.length;
}

/** Alert every active admin (the "Admin alerts" feed). */
export async function notifyAdmins(n: NotificationInput, transaction?: Transaction) {
  const admins = await db().User.findAll({
    where: { role: { [Op.in]: ADMIN_ROLES }, status: "active" },
    attributes: ["id"],
    transaction,
  });
  return notifyUsers(admins.map((a) => a.id), n, transaction);
}

export type Audience = "all" | "paid" | "pending" | "batch";

/** Resolve an audience selection to students (with their user record). */
export async function studentsForAudience(audience: Audience, batchId?: number | null): Promise<Student[]> {
  const where: WhereOptions = {};
  if (audience === "paid") Object.assign(where, { paymentStatus: "paid" });
  if (audience === "pending") Object.assign(where, { paymentStatus: { [Op.in]: ["pending", "failed"] } });
  if (audience === "batch") Object.assign(where, { batchId: batchId ?? -1 });
  const { Student: S, User: U } = db();
  return S.findAll({
    where,
    include: [{ model: U, as: "user", required: true, where: { status: { [Op.notIn]: ["blocked"] } } }],
  });
}

export async function listForUser(userId: number, limit = 50) {
  const { Notification } = db();
  const [items, unread] = await Promise.all([
    Notification.findAll({ where: { userId }, order: [["createdAt", "DESC"]], limit }),
    Notification.count({ where: { userId, readAt: null } }),
  ]);
  return { items, unread };
}

export async function markAllRead(userId: number) {
  await db().Notification.update({ readAt: new Date() }, { where: { userId, readAt: null } });
}

export async function markRead(userId: number, id: number) {
  await db().Notification.update({ readAt: new Date() }, { where: { userId, id, readAt: null } });
}
