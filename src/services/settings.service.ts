import "server-only";
import { db } from "@/models";

/** Typed access to the key/value settings table, with prototype defaults. */

export interface InstitutionSettings {
  name: string;
  shortName: string;
  tagline: string;
  portalTitle: string;
  email: string;
  phone: string;
  gstin: string;
  sacCode: string;
  address: string;
  announcement: string;
  logoPath: string | null;
}
export interface PaymentSettings {
  mode: "test" | "live";
  keyId: string;
}
export interface SmtpSettings {
  host: string;
  port: number;
  encryption: "SSL" | "TLS";
  username: string;
  fromName: string;
}
export interface ExamRules {
  defaultDuration: number;
  positiveMarks: number;
  negativeMarks: number;
  autoSave: "every_answer" | "every_15s";
  maxTabSwitchWarnings: number;
  allowResume: boolean;
  autoSubmitOnTimeUp: boolean;
  requireResultApproval: boolean;
}
export interface ScorecardSettings {
  signatoryTitle: string;
  signatoryName: string;
  showPercentile: boolean;
  showCategoryRank: boolean;
  watermark: string;
  logoPath: string | null;
  signaturePath: string | null;
}

/** Public website content that the administrator controls. */
export interface WebsiteSettings {
  showStats: boolean;
  /** A figure to show instead of the live database count; null shows the count. */
  stats: { students: number | null; questions: number | null; exams: number | null; assessments: number | null };
  testimonials: { name: string; exam: string; review: string; photoPath: string | null; approved: boolean }[];
  social: { facebook: string; instagram: string; youtube: string; x: string; linkedin: string };
}

export interface SettingsMap {
  website: WebsiteSettings;
  institution: InstitutionSettings;
  payment: PaymentSettings;
  smtp: SmtpSettings;
  exam_rules: ExamRules;
  scorecard: ScorecardSettings;
}

export const SETTING_DEFAULTS: SettingsMap = {
  website: {
    showStats: true,
    stats: { students: null, questions: null, exams: null, assessments: null },
    testimonials: [],
    social: { facebook: "", instagram: "", youtube: "", x: "", linkedin: "" },
  },
  institution: {
    name: "TESTIFY",
    shortName: "TESTIFY",
    tagline: "Learn. Practice. Achieve.",
    portalTitle: "NEET Model Examination",
    email: "exams@testify.in",
    phone: "+91 98765 43210",
    gstin: "33ABCDE1234F1Z5",
    sacCode: "999293",
    address: "2nd Floor, Gandhi Road, Erode, Tamil Nadu 638001",
    announcement: "",
    logoPath: null,
  },
  payment: { mode: "test", keyId: "" },
  smtp: { host: "", port: 465, encryption: "SSL", username: "", fromName: "TESTIFY Exam Cell" },
  exam_rules: {
    defaultDuration: 200,
    positiveMarks: 4,
    negativeMarks: 1,
    autoSave: "every_answer",
    maxTabSwitchWarnings: 3,
    allowResume: true,
    autoSubmitOnTimeUp: true,
    requireResultApproval: true,
  },
  scorecard: {
    signatoryTitle: "Controller of Examinations",
    signatoryName: "",
    showPercentile: true,
    showCategoryRank: true,
    watermark: "MODEL EXAMINATION",
    logoPath: null,
    signaturePath: null,
  },
};

export async function getSetting<K extends keyof SettingsMap>(key: K): Promise<SettingsMap[K]> {
  const row = await db().Setting.findByPk(key);
  return { ...SETTING_DEFAULTS[key], ...((row?.value as Partial<SettingsMap[K]>) ?? {}) };
}

export async function setSetting<K extends keyof SettingsMap>(
  key: K,
  value: Partial<SettingsMap[K]>,
  userId: number | null
): Promise<SettingsMap[K]> {
  const merged = { ...(await getSetting(key)), ...value };
  await db().Setting.upsert({ key, value: merged as unknown as Record<string, unknown>, updatedBy: userId });
  return merged;
}
