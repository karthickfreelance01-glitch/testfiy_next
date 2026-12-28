import { api, intParam } from "@/lib/api";
import { deleteSubject } from "@/services/question.service";

export const DELETE = api<{ id: string }>(
  async ({ params, user, ip }) => {
    await deleteSubject(user!, intParam(params.id), ip);
    return { deleted: true };
  },
  { auth: "admin", permission: "questions.manage" }
);
