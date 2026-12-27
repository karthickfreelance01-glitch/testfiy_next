import { api } from "@/lib/api";
import { clearSession, logoutEverywhere } from "@/services/auth.service";

/** POST /api/auth/logout            sign out here
 *  POST /api/auth/logout?all=1      sign out on every device */
export const POST = api(
  async ({ req, user }) => {
    if (user && req.nextUrl.searchParams.get("all") === "1") await logoutEverywhere(user);
    return clearSession();
  },
  { auth: "optional" }
);
