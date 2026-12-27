import { api, parseBody } from "@/lib/api";
import { changePassword, toSessionUser, withSession } from "@/services/auth.service";
import { changePasswordSchema } from "@/validations/auth";

/** Changing the password signs out other devices; this one gets a fresh session. */
export const POST = api(
  async ({ req, user, ip }) => {
    const input = await parseBody(req, changePasswordSchema);
    const updated = await changePassword(user!, input.currentPassword, input.password, ip);
    return withSession({ user: toSessionUser(updated) }, updated, true);
  },
  { auth: "user", allowPending: true }
);
