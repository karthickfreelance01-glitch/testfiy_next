import { api, intParam } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { db } from "@/models";
import { attemptSummary } from "@/services/attempt.service";

export const GET = api<{ sessionId: string }>(
  async ({ params, student }) => {
    const attempt = await db().ExamAttempt.findOne({ where: { sessionId: intParam(params.sessionId), studentId: student!.id } });
    if (!attempt) throw notFound("Attempt");
    return attemptSummary(attempt.id);
  },
  { auth: "student" }
);
