import "server-only";
import crypto from "crypto";
import { Op } from "sequelize";
import type { z } from "zod";
import { env } from "@/config/env";
import { hashPassword } from "@/lib/auth";
import { badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { avatarColor } from "@/lib/format";
import { db, type User } from "@/models";
import { ADMIN_ROLES } from "@/models/user";
import type {
  adminUserSchema,
  examRulesSchema,
  institutionSettingsSchema,
  paymentSettingsSchema,
  scorecardSettingsSchema,
  smtpSettingsSchema, websiteSettingsSchema,
} from "@/validations/admin";
import { IMAGE_MAX_BYTES } from "@/validations/auth";
import { audit } from "./audit.service";
import { sendActivation } from "./auth.service";
import { appUrl } from "./email.service";
import { getSetting, setSetting } from "./settings.service";
import { deleteUpload, saveImage } from "./upload.service";

/** Settings screens and admin user management. Secrets stay in .env and are only reported as set / not set. */

export async function getAllSettings() {
  const e = env();
  const [institution, payment, smtp, examRules, scorecard, website, plans] = await Promise.all([
    getSetting("institution"),
    getSetting("payment"),
    getSetting("smtp"),
    getSetting("exam_rules"),
    getSetting("scorecard"),
    getSetting("website"),
    db().Plan.findAll({ order: [["sortOrder", "ASC"]] }),
  ]);
  const fee = (code: string) => Number(plans.find((p) => p.code === code)?.price ?? 0);
  return {
    website,
    institution,
    payment: {
      ...payment,
      gatewayMode: e.PAYMENT_MODE,
      keyIdEnv: e.RAZORPAY_KEY_ID ? `${e.RAZORPAY_KEY_ID.slice(0, 12)}…` : "",
      secretConfigured: !!e.RAZORPAY_KEY_SECRET,
      webhookConfigured: !!e.RAZORPAY_WEBHOOK_SECRET,
      webhookUrl: appUrl("/api/webhooks/razorpay"),
      fees: { single: fee("single"), series: fee("series"), complete: fee("complete") },
    },
    smtp: { ...smtp, passwordConfigured: !!e.SMTP_PASSWORD },
    examRules,
    scorecard,
  };
}

export async function saveInstitution(admin: User, input: z.infer<typeof institutionSettingsSchema>, ip: string) {
  const v = await setSetting("institution", input, admin.id);
  await audit({ action: "settings.institution", message: "Institution settings saved", actor: admin, ip });
  return v;
}

export async function saveWebsite(admin: User, input: z.infer<typeof websiteSettingsSchema>, ip: string) {
  const before = await getSetting("website");
  const v = await setSetting("website", input, admin.id);
  // Remove photos that no testimonial uses any more (never the logo or signature).
  const [inst, sc] = await Promise.all([getSetting("institution"), getSetting("scorecard")]);
  const keep = new Set([...input.testimonials.map((t) => t.photoPath), inst.logoPath, sc.logoPath, sc.signaturePath]);
  for (const t of before.testimonials) if (t.photoPath && !keep.has(t.photoPath)) await deleteUpload(t.photoPath);
  await audit({ action: "settings.website", message: "Website content saved", actor: admin, ip });
  return v;
}

/** Stores a testimonial photograph; it is attached when the website content is saved. */
export async function uploadTestimonialPhoto(file: File) {
  const path = await saveImage(file, "branding", IMAGE_MAX_BYTES);
  return { path, url: `/api/files/${path}` };
}

export async function savePayment(admin: User, input: z.infer<typeof paymentSettingsSchema>, ip: string) {
  const { sequelize, Plan } = db();
  await sequelize.transaction(async (transaction) => {
    for (const [code, price] of Object.entries(input.fees)) {
      await Plan.update({ price }, { where: { code }, transaction });
    }
  });
  const v = await setSetting("payment", { mode: input.mode, keyId: input.keyId }, admin.id);
  await audit({ action: "settings.payment", message: `Payment settings saved (fees ${input.fees.single}/${input.fees.series}/${input.fees.complete})`, actor: admin, ip });
  return v;
}

export async function saveSmtp(admin: User, input: z.infer<typeof smtpSettingsSchema>, ip: string) {
  const v = await setSetting("smtp", input, admin.id);
  await audit({ action: "settings.smtp", message: "SMTP settings saved", actor: admin, ip });
  return v;
}

export async function saveExamRules(admin: User, input: z.infer<typeof examRulesSchema>, ip: string) {
  const v = await setSetting("exam_rules", input, admin.id);
  await audit({ action: "settings.exam_rules", message: "Examination rules saved", actor: admin, ip });
  return v;
}

export async function saveScorecard(admin: User, input: z.infer<typeof scorecardSettingsSchema>, ip: string) {
  const v = await setSetting("scorecard", input, admin.id);
  await audit({ action: "settings.scorecard", message: "Scorecard template saved", actor: admin, ip });
  return v;
}

/** Logo (institution + scorecard) or signature image. */
export async function uploadBranding(admin: User, kind: "logo" | "signature", file: File, ip: string) {
  const path = await saveImage(file, "branding", IMAGE_MAX_BYTES);
  if (kind === "logo") {
    const [inst, sc] = await Promise.all([getSetting("institution"), getSetting("scorecard")]);
    await setSetting("institution", { logoPath: path }, admin.id);
    await setSetting("scorecard", { logoPath: path }, admin.id);
    if (inst.logoPath && inst.logoPath !== sc.logoPath) await deleteUpload(inst.logoPath);
    if (sc.logoPath) await deleteUpload(sc.logoPath);
  } else {
    const sc = await getSetting("scorecard");
    await setSetting("scorecard", { signaturePath: path }, admin.id);
    await deleteUpload(sc.signaturePath);
  }
  await audit({ action: `settings.${kind}`, message: `${kind === "logo" ? "Logo" : "Signature"} uploaded`, actor: admin, ip });
  return { path, url: `/api/files/${path}` };
}

// ----------------------------------------------------------- admin users
export async function listAdmins() {
  const rows = await db().User.findAll({ where: { role: { [Op.in]: ADMIN_ROLES } }, order: [["id", "ASC"]] });
  return rows.map((u) => u.toSafeJSON());
}

export async function inviteAdmin(admin: User, input: z.infer<typeof adminUserSchema>, ip: string) {
  const { User: U } = db();
  if (await U.findOne({ where: { email: input.email.toLowerCase() } })) throw conflict("An account with this email already exists.");
  const user = await U.create({
    name: input.name,
    email: input.email,
    passwordHash: await hashPassword(crypto.randomBytes(24).toString("base64url")),
    role: input.role,
    status: "pending",
    avatarColor: avatarColor(input.name),
    lastLoginAt: null,
    activatedAt: null,
  });
  await sendActivation(user);
  await audit({ action: "admin.invited", message: `Invited ${input.email} as ${input.role}`, actor: admin, entityType: "user", entityId: user.id, ip });
  return user.toSafeJSON();
}

export async function updateAdmin(admin: User, id: number, input: z.infer<typeof adminUserSchema>, ip: string) {
  const { User: U } = db();
  const user = await U.findByPk(id);
  if (!user || !user.isAdmin) throw notFound("Admin user");
  const status = input.status ?? user.status;
  if (user.id === admin.id && (input.role !== user.role || status !== "active")) {
    throw forbidden("You cannot change your own role or block your own account.");
  }
  if (user.role === "super_admin" && (input.role !== "super_admin" || status !== "active")) {
    const others = await U.count({ where: { role: "super_admin", status: "active", id: { [Op.ne]: id } } });
    if (!others) throw badRequest("At least one active super admin is required.");
  }
  const other = await U.findOne({ where: { email: input.email.toLowerCase(), id: { [Op.ne]: id } } });
  if (other) throw conflict("Another account already uses this email.");
  const revoke = input.role !== user.role || status !== user.status;
  await user.update({ name: input.name, email: input.email, role: input.role, status, tokenVersion: revoke ? user.tokenVersion + 1 : user.tokenVersion });
  await audit({ action: "admin.updated", message: `Updated admin ${user.email} (${input.role}, ${status})`, actor: admin, entityType: "user", entityId: id, ip });
  return user.toSafeJSON();
}

export async function resendAdminInvite(admin: User, id: number, ip: string) {
  const user = await db().User.findByPk(id);
  if (!user || !user.isAdmin) throw notFound("Admin user");
  await sendActivation(user);
  await audit({ action: "admin.invite_resent", message: `Activation link re-sent to ${user.email}`, actor: admin, entityType: "user", entityId: id, ip });
}
