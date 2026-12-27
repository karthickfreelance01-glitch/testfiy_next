import { z } from "zod";
import { api, formFile, parseBody } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { saveScorecard, uploadBranding } from "@/services/admin.service";
import { getSetting } from "@/services/settings.service";
import { scorecardSettingsSchema } from "@/validations/admin";

/** Scorecard template (Scorecard Management › Template settings). */
export const GET = api(async () => getSetting("scorecard"), { auth: "admin", permission: "scorecards.manage" });

export const PUT = api(
  async ({ req, user, ip }) => saveScorecard(user!, await parseBody(req, scorecardSettingsSchema), ip),
  { auth: "admin", permission: "scorecards.manage" }
);

/** Multipart "file", ?kind=logo|signature */
export const POST = api(
  async ({ req, user, ip }) => {
    const kind = z.enum(["logo", "signature"]).parse(req.nextUrl.searchParams.get("kind"));
    const file = formFile(await req.formData(), "file");
    if (!file) throw badRequest("Choose an image to upload.");
    return uploadBranding(user!, kind, file, ip);
  },
  { auth: "admin", permission: "scorecards.manage" }
);
