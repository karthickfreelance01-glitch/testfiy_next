import { api, parseBody } from "@/lib/api";
import { createSubject, listSubjectsWithTopics } from "@/services/question.service";
import { subjectSchema } from "@/validations/admin";

export const GET = api(async () => listSubjectsWithTopics(), { auth: "admin", permission: "questions.manage" });

export const POST = api(
  async ({ req, user, ip }) => createSubject(user!, await parseBody(req, subjectSchema), ip),
  { auth: "admin", permission: "questions.manage" }
);
