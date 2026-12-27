import { api, intParam, parseBody } from "@/lib/api";
import { deleteTopic, saveTopic } from "@/services/question.service";
import { topicSchema } from "@/validations/admin";

type P = { id: string };

export const PUT = api<P>(
  async ({ params, req, user, ip }) => saveTopic(user!, await parseBody(req, topicSchema), intParam(params.id), ip),
  { auth: "admin", permission: "questions.manage" }
);

export const DELETE = api<P>(
  async ({ params, user, ip }) => {
    await deleteTopic(user!, intParam(params.id), ip);
    return { deleted: true };
  },
  { auth: "admin", permission: "questions.manage" }
);
