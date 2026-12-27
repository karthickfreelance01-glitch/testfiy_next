import { api } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { listPdfs, uploadPdfs } from "@/services/library.service";

export const GET = api(async () => listPdfs(), { auth: "admin", permission: "questions.manage" });

/** Multipart: repeated "file", "title" and "subject" fields, in the same order. */
export const POST = api(
  async ({ req, user, ip }) => {
    const form = await req.formData().catch(() => null);
    if (!form) throw badRequest("Choose at least one PDF file.");
    const titles = form.getAll("title").map(String);
    const subjects = form.getAll("subject").map(String);
    const items = form
      .getAll("file")
      .map((file, i) => ({ file, title: titles[i] ?? "", subject: subjects[i] ?? "" }))
      .filter((x): x is { file: File; title: string; subject: string } => typeof x.file !== "string" && x.file.size > 0);
    return uploadPdfs(user!, items, ip);
  },
  { auth: "admin", permission: "questions.manage" }
);
