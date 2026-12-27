import { api, intParam, parseBody } from "@/lib/api";
import { recordEvent } from "@/services/attempt.service";
import { examEventSchema } from "@/validations/student";

/** heartbeat | tab_switch | reconnect */
export const POST = api<{ sessionId: string }>(
  async ({ params, student, user, req, ip }) => {
    const { type } = await parseBody(req, examEventSchema);
    return recordEvent(student!, user!, intParam(params.sessionId), type, ip);
  },
  { auth: "student" }
);
