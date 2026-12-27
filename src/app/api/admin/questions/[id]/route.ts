import { api, formFile, intParam, parseForm } from "@/lib/api";
import { deleteQuestion, getQuestion, updateQuestion } from "@/services/question.service";
import { questionSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getQuestion(intParam(params.id)), { auth: "admin", permission: "questions.manage" });

export const PUT = api<P>(
  async ({ params, req, user, ip }) => {
    const { data, form } = await parseForm(req, questionSchema);
    return updateQuestion(user!, intParam(params.id), data, formFile(form, "image"), form.get("removeImage") === "1", ip);
  },
  { auth: "admin", permission: "questions.manage" }
);

/** Deletes, or archives when the question was used in an examination. */
export const DELETE = api<P>(async ({ params, user, ip }) => deleteQuestion(user!, intParam(params.id), ip), {
  auth: "admin",
  permission: "questions.manage",
});
