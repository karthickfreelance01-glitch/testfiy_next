import { api, intParam, parseBody } from "@/lib/api";
import { resendAdminInvite, updateAdmin } from "@/services/admin.service";
import { adminUserSchema } from "@/validations/admin";

type P = { id: string };

export const PUT = api<P>(
  async ({ params, req, user, ip }) => updateAdmin(user!, intParam(params.id), await parseBody(req, adminUserSchema), ip),
  { auth: "admin", permission: "settings.manage" }
);

/** POST re-sends the activation link. */
export const POST = api<P>(
  async ({ params, user, ip }) => {
    await resendAdminInvite(user!, intParam(params.id), ip);
    return { ok: true };
  },
  { auth: "admin", permission: "settings.manage" }
);
