import { api, intParam, parseBody } from "@/lib/api";
import { deleteExam, duplicateExam, getExam, saveExam } from "@/services/exam.service";
import { examSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getExam(intParam(params.id)), { auth: "admin", permission: "exams.manage" });

export const PUT = api<P>(
  async ({ params, req, user, ip }) => saveExam(user!, await parseBody(req, examSchema), intParam(params.id), ip),
  { auth: "admin", permission: "exams.manage" }
);

/** POST duplicates the examination as a draft. */
export const POST = api<P>(async ({ params, user, ip }) => duplicateExam(user!, intParam(params.id), ip), {
  auth: "admin",
  permission: "exams.manage",
});

export const DELETE = api<P>(
  async ({ params, user, ip }) => {
    await deleteExam(user!, intParam(params.id), ip);
    return { deleted: true };
  },
  { auth: "admin", permission: "exams.manage" }
);
