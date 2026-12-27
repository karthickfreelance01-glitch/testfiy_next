import { api } from "@/lib/api";
import { listStudentExams } from "@/services/attempt.service";

export const GET = api(async ({ student }) => listStudentExams(student!), { auth: "student" });
