import { z } from "zod";
import { api, paginated, parseBody, parseQuery } from "@/lib/api";
import { emailLogs, sendBulkEmail } from "@/services/communication.service";
import { bulkEmailSchema, listQuerySchema } from "@/validations/admin";

/** Delivery log with 30-day stats. */
export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, listQuerySchema.extend({ status: z.string().optional() }));
    const { rows, total, stats } = await emailLogs(q);
    return paginated(rows, total, q.page, q.pageSize, { stats });
  },
  { auth: "admin", permission: "emails.manage" }
);

/** Compose bulk email. */
export const POST = api(
  async ({ req, user, ip }) => sendBulkEmail(user!, await parseBody(req, bulkEmailSchema), ip),
  { auth: "admin", permission: "emails.manage" }
);
