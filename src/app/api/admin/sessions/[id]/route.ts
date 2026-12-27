import { api, intParam, parseBody } from "@/lib/api";
import { forbidden } from "@/lib/errors";
import { can } from "@/lib/permissions";
import { controlSession, getSessionForControl } from "@/services/exam-session.service";
import { sessionActionSchema } from "@/validations/admin";

type P = { id: string };

/** Control-centre overview: status, server clock, progress, activity log. */
export const GET = api<P>(async ({ params }) => getSessionForControl(intParam(params.id)), { auth: "admin", permission: "exams.control" });

/** { action: start | stop | resume | end | approve | publish | recalculate } */
export const POST = api<P>(
  async ({ params, req, user, ip }) => {
    const { action } = await parseBody(req, sessionActionSchema);
    const needs = ["approve", "publish", "recalculate"].includes(action) ? "results.manage" : "exams.control";
    if (!can(user!.role, needs)) throw forbidden();
    return controlSession(user!, intParam(params.id), action, ip);
  },
  { auth: "admin" }
);
