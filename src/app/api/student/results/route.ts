import { api } from "@/lib/api";
import { listStudentResults } from "@/services/result.service";

export const GET = api(async ({ student }) => listStudentResults(student!.id), { auth: "student" });
