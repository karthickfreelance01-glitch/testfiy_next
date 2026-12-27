import { api } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { listImages, uploadImages } from "@/services/library.service";

export const GET = api(async () => listImages(), { auth: "admin", permission: "questions.manage" });

/** Multipart: one or more "file" fields. */
export const POST = api(
  async ({ req, user, ip }) => {
    const form = await req.formData().catch(() => null);
    if (!form) throw badRequest("Choose at least one image.");
    const files = form.getAll("file").filter((f): f is File => typeof f !== "string" && f.size > 0);
    return uploadImages(user!, files, ip);
  },
  { auth: "admin", permission: "questions.manage" }
);
