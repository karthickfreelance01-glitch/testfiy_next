import { api } from "@/lib/api";
import { forbidden, unauthorized } from "@/lib/errors";
import { readUpload } from "@/services/upload.service";

/**
 * Serves uploads with access control:
 *   branding/*   public (logo, signature on scorecards)
 *   questions/*  any signed-in user
 *   photos/*     admins, or the student who owns the photo
 */
export const GET = api<{ path: string[] }>(
  async ({ params, user }) => {
    const relative = (params.path ?? []).join("/");
    const file = await readUpload(relative);
    if (file.folder !== "branding") {
      if (!user) throw unauthorized();
      if (file.folder === "photos" && !user.isAdmin && user.student?.photoPath !== relative) throw forbidden();
    }
    return new Response(new Uint8Array(file.data), {
      headers: {
        "Content-Type": file.type,
        "Cache-Control": file.folder === "branding" ? "public, max-age=3600" : "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { auth: "optional" }
);
