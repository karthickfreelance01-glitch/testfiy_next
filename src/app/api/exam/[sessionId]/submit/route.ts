import { api, intParam } from "@/lib/api";
import { submitAttempt } from "@/services/attempt.service";

/** Final submit; repeating it returns the same summary. */
export const POST = api<{ sessionId: string }>(
  async ({ params, student, user, ip }) => submitAttempt(student!, user!, intParam(params.sessionId), ip),
  { auth: "student" }
);
