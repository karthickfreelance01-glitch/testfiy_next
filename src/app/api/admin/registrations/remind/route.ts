import { api } from "@/lib/api";
import { remindAllPending } from "@/services/student.service";

export const POST = api(async ({ user, ip }) => remindAllPending(user!, ip), { auth: "admin", permission: "registrations.manage" });
