import { api, intParam, parseBody } from "@/lib/api";
import { saveAnswer } from "@/services/attempt.service";
import { saveAnswerSchema } from "@/validations/student";

export const POST = api<{ sessionId: string }>(
  async ({ params, student, req }) => saveAnswer(student!, intParam(params.sessionId), await parseBody(req, saveAnswerSchema)),
  { auth: "student" }
);
