import { api } from "@/lib/api";
import { forbidden, notFound, unauthorized } from "@/lib/errors";
import { db } from "@/models";
import { readUpload } from "@/services/upload.service";

/**
 * Serves uploads with access control:
 *   branding/*   public (logo, signature on scorecards)
 *   questions/*  any signed-in user
 *   photos/*     admins, or the student who owns the photo
 *   pdfs/*       admins, or paid students while the PDF is visible to them
 *                (?download=1 saves it under its title)
 */
export const GET = api<{ path: string[] }>(
  async ({ req, params, user }) => {
    const relative = (params.path ?? []).join("/");
    const file = await readUpload(relative);
    if (file.folder !== "branding") {
      if (!user) throw unauthorized();
      if (file.folder === "photos" && !user.isAdmin && user.student?.photoPath !== relative) throw forbidden();
    }
    const extra: Record<string, string> = {};
    if (file.folder === "pdfs") {
      const pdf = await db().QuestionPdf.findOne({ where: { filePath: relative } });
      if (!pdf) throw notFound("File");
      if (!user!.isAdmin && (!pdf.isVisible || user!.status === "pending")) throw forbidden();
      const name = `${pdf.title.replace(/[\\/:*?"<>|]/g, " ")}.pdf`;
      const mode = req.nextUrl.searchParams.has("download") ? "attachment" : "inline";
      extra["Content-Disposition"] = `${mode}; filename="question-paper.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`;
    }
    return new Response(new Uint8Array(file.data), {
      headers: {
        ...extra,
        "Content-Type": file.type,
        "Cache-Control": file.folder === "branding" ? "public, max-age=3600" : "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { auth: "optional" }
);
