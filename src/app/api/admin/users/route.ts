import { api, parseBody } from "@/lib/api";
import { inviteAdmin, listAdmins } from "@/services/admin.service";
import { adminUserSchema } from "@/validations/admin";

export const GET = api(async () => listAdmins(), { auth: "admin", permission: "settings.manage" });

export const POST = api(
  async ({ req, user, ip }) => inviteAdmin(user!, await parseBody(req, adminUserSchema), ip),
  { auth: "admin", permission: "settings.manage" }
);
