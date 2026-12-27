import { api, parseBody } from "@/lib/api";
import { saveTopic } from "@/services/question.service";
import { topicSchema } from "@/validations/admin";

export const POST = api(
  async ({ req, user, ip }) => saveTopic(user!, await parseBody(req, topicSchema), null, ip),
  { auth: "admin", permission: "questions.manage" }
);
