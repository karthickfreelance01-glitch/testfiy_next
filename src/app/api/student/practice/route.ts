import { api } from "@/lib/api";
import { practiceQuestions } from "@/services/library.service";

export const GET = api(async () => practiceQuestions(), { auth: "student" });
