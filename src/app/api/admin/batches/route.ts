import { api, parseBody } from "@/lib/api";
import { listBatches, saveBatch } from "@/services/exam.service";
import { batchSchema } from "@/validations/admin";

export const GET = api(async () => listBatches(), { auth: "admin", permission: "batches.manage" });

export const POST = api(
  async ({ req, user, ip }) => saveBatch(user!, await parseBody(req, batchSchema), null, ip),
  { auth: "admin", permission: "batches.manage" }
);
