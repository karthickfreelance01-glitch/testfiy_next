import { api } from "@/lib/api";
import { deleteImage } from "@/services/library.service";

export const DELETE = api<{ id: string }>(async ({ params, user, ip }) => deleteImage(user!, Number(params.id), ip), {
  auth: "admin",
  permission: "questions.manage",
});
