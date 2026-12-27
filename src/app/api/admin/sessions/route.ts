import { api } from "@/lib/api";
import { controlSessions } from "@/services/exam-session.service";

export const GET = api(async () => controlSessions(), { auth: "admin", permission: "exams.control" });
