import { api, intParam } from "@/lib/api";
import { getMonitor } from "@/services/exam-session.service";

export const GET = api<{ id: string }>(async ({ params }) => getMonitor(intParam(params.id)), { auth: "admin", permission: "exams.control" });
