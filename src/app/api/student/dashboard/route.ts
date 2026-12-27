import { api } from "@/lib/api";
import { studentDashboard } from "@/services/dashboard.service";

export const GET = api(async ({ user, student }) => studentDashboard(user!, student!), { auth: "student" });
