import { z } from "zod";
import { api, intParam, parseBody } from "@/lib/api";
import { resendActivation, sendResetLink } from "@/services/student.service";

export const POST = api<{ id: string }>(
  async ({ params, req, user, ip }) => {
    const { action } = await parseBody(req, z.object({ action: z.enum(["resend_activation", "reset_password"]) }));
    const id = intParam(params.id);
    if (action === "resend_activation") await resendActivation(user!, id, ip);
    else await sendResetLink(user!, id, ip);
    return { ok: true };
  },
  { auth: "admin", permission: "students.manage" }
);
