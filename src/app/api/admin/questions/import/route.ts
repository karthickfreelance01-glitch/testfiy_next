import { api, formFile } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { importQuestions } from "@/services/question.service";

export const POST = api(
  async ({ req, user, ip }) => {
    const file = formFile(await req.formData(), "file");
    if (!file) throw badRequest("Choose a CSV file to import.");
    return importQuestions(user!, file, ip);
  },
  { auth: "admin", permission: "questions.manage" }
);
