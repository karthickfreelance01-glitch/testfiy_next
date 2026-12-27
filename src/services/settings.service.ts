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

export interface SettingsMap {
  institution: InstitutionSettings;
  payment: PaymentSettings;
  smtp: SmtpSettings;
  exam_rules: ExamRules;
  scorecard: ScorecardSettings;
}

export const SETTING_DEFAULTS: SettingsMap = {
  institution: {
    name: "Testify NEET Academy",
    shortName: "Testify NEET",
    tagline: "Model Examination",
    portalTitle: "NEET Model Examination",
    email: "exams@macnusneet.in",
    phone: "+91 98765 43210",
    gstin: "33ABCDE1234F1Z5",
    sacCode: "999293",
    address: "2nd Floor, Gandhi Road, Erode, Tamil Nadu 638001",
    announcement: "",
    logoPath: null,
  },
  payment: { mode: "test", keyId: "" },
  smtp: { host: "", port: 465, encryption: "SSL", username: "", fromName: "Testify NEET Exam Cell" },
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
