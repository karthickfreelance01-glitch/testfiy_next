import { api } from "@/lib/api";
import { ROLE_PERMISSIONS } from "@/lib/permissions";
import { homeFor, toSessionUser } from "@/services/auth.service";

export const GET = api(
  async ({ user }) => {
    if (!user) return { user: null };
    return { user: toSessionUser(user), permissions: ROLE_PERMISSIONS[user.role], home: homeFor(user) };
  },
  { auth: "optional" }
);
