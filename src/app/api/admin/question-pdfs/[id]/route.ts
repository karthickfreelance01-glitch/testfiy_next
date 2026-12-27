import { z } from "zod";
import { api, parseBody } from "@/lib/api";
import { PDF_SUBJECTS } from "@/models/catalog";
import { deletePdf, updatePdf } from "@/services/library.service";

const patchSchema = z.object({
  title: z.string().trim().min(1, "Enter a name.").max(120).optional(),
  subject: z.enum(PDF_SUBJECTS).optional(),
  isVisible: z.boolean().optional(),
});

export const PATCH = api<{ id: string }>(
  async ({ req, params, user, ip }) => updatePdf(user!, Number(params.id), await parseBody(req, patchSchema), ip),
  { auth: "admin", permission: "questions.manage" }
);

export const DELETE = api<{ id: string }>(async ({ params, user, ip }) => deletePdf(user!, Number(params.id), ip), {
  auth: "admin",
  permission: "questions.manage",
});
