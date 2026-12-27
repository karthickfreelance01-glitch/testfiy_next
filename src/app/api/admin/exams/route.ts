import { api, parseBody } from "@/lib/api";
import { listExams, saveExam } from "@/services/exam.service";
import { examSchema } from "@/validations/admin";

export const GET = api(async () => listExams(), { auth: "admin", permission: "exams.manage" });

export const POST = api(
  async ({ req, user, ip }) => saveExam(user!, await parseBody(req, examSchema), null, ip),
  { auth: "admin", permission: "exams.manage" }
);
