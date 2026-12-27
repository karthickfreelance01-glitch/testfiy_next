import { api, intParam } from "@/lib/api";
import { getPaper } from "@/services/attempt.service";

/** The attempt's questions in its own order, without the answer key. */
export const GET = api<{ sessionId: string }>(
  async ({ params, student, user }) => getPaper(student!, user!, intParam(params.sessionId)),
  { auth: "student" }
);
