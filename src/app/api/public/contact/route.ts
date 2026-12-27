import { api, parseBody } from "@/lib/api";
import { submitContact } from "@/services/public.service";
import { contactSchema } from "@/validations/admin";

export const POST = api(
  async ({ req, ip }) => submitContact(await parseBody(req, contactSchema), ip),
  { auth: "public" }
);
