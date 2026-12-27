import { api, intParam, parseBody } from "@/lib/api";
import { getPaper, savePaper } from "@/services/exam.service";
import { paperSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getPaper(intParam(params.id)), { auth: "admin", permission: "exams.manage" });

export const PUT = api<P>(
  async ({ params, req, user, ip }) => savePaper(user!, intParam(params.id), (await parseBody(req, paperSchema)).questionIds, ip),
  { auth: "admin", permission: "exams.manage" }
);
