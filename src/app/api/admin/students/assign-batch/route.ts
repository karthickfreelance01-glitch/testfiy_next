import { api, parseBody } from "@/lib/api";
import { assignBatch } from "@/services/student.service";
import { assignBatchSchema } from "@/validations/admin";

export const POST = api(
  async ({ req, user, ip }) => assignBatch(user!, await parseBody(req, assignBatchSchema), ip),
  { auth: "admin", permission: "students.manage" }
);
