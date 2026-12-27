import { api, formFile, paginated, parseForm, parseQuery } from "@/lib/api";
import { createQuestion, listQuestions } from "@/services/question.service";
import { questionFilterSchema, questionSchema } from "@/validations/admin";

export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, questionFilterSchema);
    const { rows, total, stats, totalQuestions } = await listQuestions(q);
    return paginated(rows, total, q.page, q.pageSize, { stats, totalQuestions });
  },
  { auth: "admin", permission: "questions.manage" }
);

/** Multipart: "data" (question JSON) + optional "image" (JPG/PNG ≤ 1 MB). */
export const POST = api(
  async ({ req, user, ip }) => {
    const { data, form } = await parseForm(req, questionSchema);
    return createQuestion(user!, data, formFile(form, "image"), ip);
  },
  { auth: "admin", permission: "questions.manage" }
);
