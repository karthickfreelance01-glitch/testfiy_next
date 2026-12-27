import { api, parseBody } from "@/lib/api";
import { login, toSessionUser, withSession } from "@/services/auth.service";
import { loginSchema } from "@/validations/auth";

export const POST = api(
  async ({ req, ip }) => {
    const input = await parseBody(req, loginSchema);
    const { user, redirect } = await login(input, ip);
    return withSession({ user: toSessionUser(user), redirect }, user, input.remember);
  },
  { auth: "public" }
);
