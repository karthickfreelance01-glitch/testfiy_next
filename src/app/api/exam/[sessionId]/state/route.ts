import { api, intParam } from "@/lib/api";
import { pollState } from "@/services/attempt.service";

/** Polled every few seconds by the exam hall: status, server time left, STOP/RESUME/END. */
export const GET = api<{ sessionId: string }>(async ({ params, student }) => pollState(student!, intParam(params.sessionId)), {
  auth: "student",
});
