import { api } from "@/lib/api";
import { listStudentPayments } from "@/services/payment.service";

export const GET = api(async ({ student }) => listStudentPayments(student!), { auth: "student", allowPending: true });
