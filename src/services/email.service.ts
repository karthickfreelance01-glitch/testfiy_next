import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/config/env";
import { db } from "@/models";
import type { EmailLog } from "@/models";
import { getSetting } from "./settings.service";

/**
 * Template-based email. Every message is written to email_logs first; it is
 * then delivered over SMTP when SMTP_PASSWORD is configured, otherwise the log
 * row is marked "skipped" (so local development never sends real mail).
 *
 * Host, port, encryption, username and sender name come from Settings > SMTP.
 * The SMTP password only ever lives in the environment.
 */

export type EmailVars = Record<string, string | number | null | undefined>;

export const renderTemplate = (text: string, vars: EmailVars) =>
  text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => (vars[k] === undefined || vars[k] === null ? "" : String(vars[k])));

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A complete HTML page: spam filters score a bare fragment worse. */
const toHtml = (subject: string, text: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head><body style="margin:0;padding:24px"><div style="font-family:Inter,Arial,sans-serif;font-size:14px;line-height:1.6;color:#0f1b33">${escapeHtml(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
    .replace(/\n/g, "<br>")}</div></body></html>`;

let transporter: Transporter | null = null;
let transporterKey = "";

async function getTransporter(): Promise<{ t: Transporter; from: string } | null> {
  const e = env();
  if (!e.SMTP_PASSWORD) return null;
  const s = await getSetting("smtp");
  const host = s.host || e.SMTP_HOST;
  const user = s.username || e.SMTP_USER;
  if (!host || !user) return null;
  const port = s.port || e.SMTP_PORT;
  const secure = s.encryption ? s.encryption === "SSL" : e.SMTP_SECURE === "true";
  const key = `${host}:${port}:${secure}:${user}`;
  if (!transporter || key !== transporterKey) {
    transporter = nodemailer.createTransport({ host, port, secure, auth: { user, pass: e.SMTP_PASSWORD } });
    transporterKey = key;
  }
  return { t: transporter, from: s.fromName ? `"${s.fromName}" <${user}>` : e.SMTP_FROM };
}

async function deliver(log: EmailLog, text: string) {
  try {
    const tx = await getTransporter();
    if (!tx) {
      await log.update({ status: "skipped", error: "SMTP is not configured (set SMTP_PASSWORD in .env)." });
      return;
    }
    // Says who is writing and why, in both the plain and HTML versions.
    const { name } = await getSetting("institution");
    const body = `${text}\n\n--\nSent by ${name} to an address used on ${env().APP_URL}`;
    await tx.t.sendMail({ from: tx.from, to: log.recipient, subject: log.subject, text: body, html: toHtml(log.subject, body) });
    await log.update({ status: "sent", sentAt: new Date(), error: null });
  } catch (err) {
    await log.update({ status: "failed", error: err instanceof Error ? err.message : String(err) }).catch(() => {});
  }
}

/** Queue one email; delivery continues after the HTTP response. */
export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  templateKey?: string | null;
  templateName?: string | null;
}) {
  const log = await db().EmailLog.create({
    recipient: input.to,
    subject: input.subject.slice(0, 255),
    templateKey: input.templateKey ?? null,
    templateName: input.templateName ?? null,
    status: "queued",
    error: null,
    sentAt: null,
  });
  void deliver(log, input.text);
  return log;
}

/** Render a stored template (if active) and queue it. Returns false when inactive/missing. */
export async function sendTemplate(key: string, to: string, vars: EmailVars): Promise<boolean> {
  const tpl = await db().EmailTemplate.findOne({ where: { key } });
  if (!tpl || !tpl.isActive) return false;
  const inst = await getSetting("institution");
  const allVars = { institution: inst.name, ...vars };
  await sendEmail({
    to,
    subject: renderTemplate(tpl.subject, allVars),
    text: renderTemplate(tpl.body, allVars),
    templateKey: tpl.key,
    templateName: tpl.name,
  });
  return true;
}

export const appUrl = (path: string) => `${env().APP_URL.replace(/\/$/, "")}${path}`;
