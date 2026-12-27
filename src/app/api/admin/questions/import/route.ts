import { api, formFile } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { importQuestions } from "@/services/question.service";

export const POST = api(
  async ({ req, user, ip }) => {
    const file = formFile(await req.formData(), "file");
    if (!file) throw badRequest("Choose an .xlsx or .csv file to import.");
    // ?check=1 reports what each row would do without saving anything.
    return importQuestions(user!, file, ip, req.nextUrl.searchParams.get("check") === "1");
  },
  { auth: "admin", permission: "questions.manage" }
);
