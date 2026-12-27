import { api, intParam, parseBody } from "@/lib/api";
import { sendTestTemplate, updateTemplate } from "@/services/communication.service";
import { emailTemplateSchema } from "@/validations/admin";

type P = { id: string };

export const PUT = api<P>(
  async ({ params, req, user, ip }) => updateTemplate(user!, intParam(params.id), await parseBody(req, emailTemplateSchema), ip),
  { auth: "admin", permission: "emails.manage" }
);

/** POST sends a test of this template to the signed-in admin. */
export const POST = api<P>(async ({ params, user }) => sendTestTemplate(user!, intParam(params.id)), {
  auth: "admin",
  permission: "emails.manage",
});
