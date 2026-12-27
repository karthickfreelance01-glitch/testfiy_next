import { api, intParam } from "@/lib/api";
import { enterExam } from "@/services/attempt.service";

export const POST = api<{ sessionId: string }>(
  async ({ params, student, user, ip, req }) => enterExam(student!, user!, intParam(params.sessionId), ip, req.headers.get("user-agent")),
  { auth: "student" }
);
