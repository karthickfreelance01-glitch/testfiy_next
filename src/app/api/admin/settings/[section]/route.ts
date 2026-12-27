import { z } from "zod";
import { api, formFile, parseBody } from "@/lib/api";
import { badRequest, forbidden } from "@/lib/errors";
import { can } from "@/lib/permissions";
import {
  saveExamRules,
  saveInstitution,
  savePayment,
  saveScorecard,
  saveSmtp,
  saveWebsite,
  uploadBranding,
  uploadTestimonialPhoto,
} from "@/services/admin.service";
import { sendTestSmtp } from "@/services/communication.service";
import {
  examRulesSchema,
  institutionSettingsSchema,
  paymentSettingsSchema,
  scorecardSettingsSchema,
  smtpSettingsSchema,
  websiteSettingsSchema,
} from "@/validations/admin";

type P = { section: string };

export const PUT = api<P>(
  async ({ params, req, user, ip }) => {
    const admin = user!;
    switch (params.section) {
      case "institution":
        return saveInstitution(admin, await parseBody(req, institutionSettingsSchema), ip);
      case "website":
        return saveWebsite(admin, await parseBody(req, websiteSettingsSchema), ip);
      case "payment":
        return savePayment(admin, await parseBody(req, paymentSettingsSchema), ip);
      case "smtp":
        return saveSmtp(admin, await parseBody(req, smtpSettingsSchema), ip);
      case "exam-rules":
        return saveExamRules(admin, await parseBody(req, examRulesSchema), ip);
      case "scorecard":
        // The scorecard template is also editable from Scorecard Management.
        return saveScorecard(admin, await parseBody(req, scorecardSettingsSchema), ip);
      default:
        throw badRequest("Unknown settings section.");
    }
  },
  { auth: "admin", permission: "settings.manage" }
);

/** POST branding (multipart "file", ?kind=logo|signature) or test-email. */
export const POST = api<P>(
  async ({ params, req, user, ip }) => {
    if (params.section === "test-email") return sendTestSmtp(user!);
    if (params.section !== "branding") throw badRequest("Unknown settings action.");
    const kind = z.enum(["logo", "signature", "testimonial"]).parse(req.nextUrl.searchParams.get("kind"));
    if (kind === "signature" && !can(user!.role, "scorecards.manage")) throw forbidden();
    const file = formFile(await req.formData(), "file");
    if (!file) throw badRequest("Choose an image to upload.");
    return kind === "testimonial" ? uploadTestimonialPhoto(file) : uploadBranding(user!, kind, file, ip);
  },
  { auth: "admin", permission: "settings.manage" }
);
