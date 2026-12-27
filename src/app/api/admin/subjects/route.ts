import { api } from "@/lib/api";
import { listSubjectsWithTopics } from "@/services/question.service";

export const GET = api(async () => listSubjectsWithTopics(), { auth: "admin", permission: "questions.manage" });
