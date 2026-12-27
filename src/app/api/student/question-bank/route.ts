import { api } from "@/lib/api";
import { studentQuestionBank } from "@/services/library.service";

export const GET = api(async () => studentQuestionBank(), { auth: "student" });
