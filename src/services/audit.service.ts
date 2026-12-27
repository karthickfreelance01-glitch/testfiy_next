import "server-only";
import type { Transaction } from "sequelize";
import { db, type User } from "@/models";
import type { AuditLevel } from "@/models/communication";

/** Append-only audit trail: admin actions, exam control and exam-hall events. */
export async function audit(input: {
  action: string;
  message: string;
  actor?: Pick<User, "id" | "name"> | null;
  entityType?: string;
  entityId?: number;
  level?: AuditLevel;
  meta?: Record<string, unknown>;
  ip?: string;
  transaction?: Transaction;
}) {
  await db().AuditLog.create(
    {
      userId: input.actor?.id ?? null,
      actorName: input.actor?.name ?? null,
      action: input.action,
      message: input.message,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      level: input.level ?? "info",
      meta: input.meta ?? null,
      ipAddress: input.ip ?? null,
    },
    { transaction: input.transaction }
  );
}
