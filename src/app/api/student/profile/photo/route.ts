import { api, formFile } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { updatePhoto } from "@/services/student.service";

export const POST = api(
  async ({ req, student }) => {
    const form = await req.formData();
    const file = formFile(form, "photo");
    if (!file) throw badRequest("Choose a photograph to upload.");
    return { photoUrl: await updatePhoto(student!, file) };
  },
  { auth: "student" }
);
