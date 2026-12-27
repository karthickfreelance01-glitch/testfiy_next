import { api, intParam, parseBody } from "@/lib/api";
import { registrationAction } from "@/services/student.service";
import { registrationActionSchema } from "@/validations/admin";

export const POST = api<{ id: string }>(
  async ({ params, req, user, ip }) => {
    const { action } = await parseBody(req, registrationActionSchema);
    return registrationAction(user!, intParam(params.id), action, ip);
  },
  { auth: "admin", permission: "registrations.manage" }
);
