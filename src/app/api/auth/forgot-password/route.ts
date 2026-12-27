import { api, parseBody } from "@/lib/api";
import { requestPasswordReset } from "@/services/auth.service";
import { forgotPasswordSchema } from "@/validations/auth";

export const POST = api(
  async ({ req, ip }) => {
    const { email } = await parseBody(req, forgotPasswordSchema);
    await requestPasswordReset(email, ip);
    return { message: "If an account exists for this email, a reset link has been sent." };
  },
  { auth: "public" }
);
