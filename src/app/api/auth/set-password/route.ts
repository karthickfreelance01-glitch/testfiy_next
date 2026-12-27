import { z } from "zod";
import { api, parseBody, parseQuery } from "@/lib/api";
import { getTokenContext, setPasswordWithToken, toSessionUser, withSession } from "@/services/auth.service";
import { setPasswordSchema } from "@/validations/auth";

/** GET ?token=…  what the link is for (name, reg. no.); POST sets the password and signs in. */
export const GET = api(
  async ({ req }) => {
    const { token } = parseQuery(req, z.object({ token: z.string().min(20) }));
    return getTokenContext(token);
  },
  { auth: "public" }
);

export const POST = api(
  async ({ req, ip }) => {
    const input = await parseBody(req, setPasswordSchema);
    const { user, redirect, signIn } = await setPasswordWithToken(input.token, input.password, ip);
    if (!signIn) return { redirect };
    return withSession({ user: toSessionUser(user), redirect }, user, true);
  },
  { auth: "public" }
);
