import { z } from "zod";
import { CATEGORY_OPTIONS, GENDER_OPTIONS, mobileField } from "./auth";

/** Admin-side forms: students, question bank, batches, exams, payments, comms, settings. */

const optStr = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));
const optDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.")
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));
const optTime = z
  .string()
  .regex(/^\d{2}:\d{2}(:\d{2})?$/, "Enter a valid time.")
  .optional()
  .nullable()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));
const id = z.coerce.number().int().positive();

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(12),
  q: z.string().trim().max(120).optional().default(""),
  sort: z.string().max(40).optional(),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
});

const optQueryDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .or(z.literal(""))
  .transform((v) => v || undefined);

export const studentFilterSchema = listQuerySchema.extend({
  batchId: z.union([z.literal("none"), z.coerce.number().int().positive()]).optional().catch(undefined),
  payment: z.string().optional(),
  category: z.string().optional(),
  status: z.string().optional(),
  registration: z.string().optional(),
});

export const paymentFilterSchema = listQuerySchema.extend({
  status: z.string().optional(),
  method: z.string().optional(),
  from: optQueryDate,
  to: optQueryDate,
});

export const questionFilterSchema = listQuerySchema.extend({
  subjectId: z.coerce.number().int().positive().optional().catch(undefined),
  topicId: z.coerce.number().int().positive().optional().catch(undefined),
  difficulty: z.string().optional(),
  status: z.string().optional(),
});

// ----------------------------------------------------------------- students
export const adminStudentSchema = z.object({
  name: z.string().trim().min(1, "Enter the student name.").max(150),
  email: z.email("Enter a valid email address."),
  mobile: mobileField,
  dob: optDate,
  gender: z.enum(GENDER_OPTIONS).optional().nullable(),
  fatherName: optStr(150),
  motherName: optStr(150),
  category: z.enum(CATEGORY_OPTIONS).optional().nullable(),
  state: optStr(60),
  city: optStr(80),
  address: optStr(500),
  batchId: id.optional().nullable(),
  planId: id.optional().nullable(),
  status: z.enum(["active", "inactive", "blocked", "pending"]).default("active"),
});

export const assignBatchSchema = z.object({
  studentIds: z.array(id).min(1, "Select at least one student."),
  batchId: id,
  notify: z.boolean().default(true),
});

export const registrationActionSchema = z.object({
  action: z.enum(["approve", "reject", "remind"]),
});

// ------------------------------------------------------------ question bank
export const subjectSchema = z.object({
  name: z.string().trim().min(1, "Enter the subject name.").max(40, "Use 40 characters or fewer."),
});

export const topicSchema = z.object({
  subjectId: id,
  name: z.string().trim().min(1, "Enter the topic name.").max(120),
  classLevel: z.enum(["XI", "XII"]).default("XI"),
  isActive: z.boolean().default(true),
});

export const questionSchema = z.object({
  subjectId: id,
  topicId: id,
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  status: z.enum(["active", "draft", "inactive"]).default("active"),
  title: z.string().trim().min(1, "Enter a short question title.").max(200),
  questionText: z.string().trim().min(1, "Enter the full question text.").max(5000),
  imagePath: optStr(255),
  options: z
    .array(z.string().trim().min(1, "Enter every option.").max(1000))
    .length(4, "Enter all four options."),
  correctOption: z.coerce.number().int().min(0).max(3),
  positiveMarks: z.coerce.number().min(0).max(100).default(4),
  negativeMarks: z.coerce.number().min(0).max(100).default(1),
  explanation: optStr(5000),
});

// ---------------------------------------------------------------- batches
export const batchSchema = z
  .object({
    name: z.string().trim().min(1, "Enter the batch name.").max(80),
    code: z
      .string()
      .trim()
      .min(1, "Enter the batch code.")
      .max(20)
      .regex(/^[A-Za-z0-9-]+$/, "Use letters, numbers and dashes only.")
      .transform((v) => v.toUpperCase()),
    capacity: z.coerce.number().int().min(1).max(100000).default(250),
    startDate: optDate,
    endDate: optDate,
    status: z.enum(["draft", "scheduled", "live", "completed"]).default("draft"),
    examId: id.optional().nullable(),
    studentIds: z.array(id).optional().default([]),
  })
  .refine((d) => !d.startDate || !d.endDate || d.endDate >= d.startDate, {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  });

// ------------------------------------------------------------------ exams
export const examSubjectSchema = z
  .object({
    subjectId: id,
    include: z.boolean().default(true),
    questionCount: z.coerce.number().int().min(1, "At least 1 question.").max(500),
    easyPct: z.coerce.number().int().min(0).max(100),
    mediumPct: z.coerce.number().int().min(0).max(100),
    hardPct: z.coerce.number().int().min(0).max(100),
    selectionMode: z.enum(["random", "manual"]).default("random"),
    manualQuestionIds: z.array(id).optional().default([]),
  })
  .refine((s) => s.easyPct + s.mediumPct + s.hardPct === 100, {
    message: "Easy + Medium + Hard must add up to 100%.",
    path: ["easyPct"],
  });

export const examSessionInputSchema = z.object({
  id: id.optional(),
  batchId: id,
  scheduledDate: optDate,
  startTime: optTime,
  endTime: optTime,
  registrationOpen: z.boolean().default(true),
});

export const examSchema = z.object({
  title: z.string().trim().min(1, "Enter the examination title.").max(200),
  code: z
    .string()
    .trim()
    .max(20)
    .regex(/^[A-Za-z0-9-]*$/, "Use letters, numbers and dashes only.")
    .optional()
    .transform((v) => (v ? v.toUpperCase() : undefined)),
  syllabus: optStr(120),
  instructions: optStr(5000),
  durationMinutes: z.coerce.number().int().min(1).max(600).default(200),
  positiveMarks: z.coerce.number().min(0).max(100).default(4),
  negativeMarks: z.coerce.number().min(0).max(100).default(1),
  allowResume: z.boolean().default(true),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  showExplanations: z.boolean().default(false),
  subjects: z.array(examSubjectSchema).min(1, "Include at least one subject."),
  sessions: z.array(examSessionInputSchema).min(1, "Assign the examination to a batch."),
  schedule: z.boolean().default(false),
  /** Students assigned individually, on top of the batches. Left as they are when omitted. */
  studentIds: z.array(id).max(500).optional(),
});

export const paperSchema = z.object({ questionIds: z.array(id).max(1000) });

export const sessionActionSchema = z.object({
  action: z.enum(["start", "stop", "resume", "end", "approve", "publish", "recalculate"]),
});

// --------------------------------------------------------------- payments
export const refundSchema = z.object({
  amount: z.coerce.number().positive("Enter the refund amount."),
  reason: z.enum(["Student request (within policy)", "Duplicate payment", "Examination cancelled"]),
  revokeAccess: z.boolean().default(true),
});

// ---------------------------------------------------------- communication
export const AUDIENCES = ["all", "paid", "pending", "batch"] as const;

export const sendNotificationSchema = z.object({
  audience: z.enum(AUDIENCES),
  batchId: id.optional().nullable(),
  type: z.enum(["exam.scheduled", "exam.reminder", "result.published", "general"]),
  title: z.string().trim().min(1, "Enter a title.").max(160),
  message: z.string().trim().min(1, "Enter a message.").max(2000),
  dashboard: z.boolean().default(true),
  email: z.boolean().default(false),
});

export const bulkEmailSchema = z.object({
  audience: z.enum(AUDIENCES),
  batchId: id.optional().nullable(),
  templateKey: z.string().optional().nullable(),
  subject: z.string().trim().min(1, "Enter a subject.").max(255),
  message: z.string().trim().min(1, "Enter a message.").max(10000),
});

export const emailTemplateSchema = z.object({
  subject: z.string().trim().min(1, "Enter a subject.").max(255),
  body: z.string().trim().min(1, "Enter the email body.").max(20000),
  isActive: z.boolean().default(true),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(150),
  mobile: mobileField,
  email: z.email("Enter a valid email.").optional().or(z.literal("")).transform((v) => v || null),
  message: z.string().trim().min(1, "Enter your message.").max(3000),
});

// ---------------------------------------------------------------- settings
export const institutionSettingsSchema = z.object({
  name: z.string().trim().min(1).max(150),
  shortName: z.string().trim().min(1).max(60),
  tagline: z.string().trim().max(60).default("Model Examination"),
  portalTitle: z.string().trim().min(1).max(150),
  email: z.email(),
  phone: z.string().trim().min(5).max(30),
  gstin: z.string().trim().max(20),
  sacCode: z.string().trim().max(10).default("999293"),
  address: z.string().trim().min(1).max(500),
  announcement: z.string().trim().max(200).optional().default(""),
  logoPath: z.string().max(255).nullable().optional(),
});

const figure = z.coerce.number().int().min(0).max(10_000_000).nullable();
const link = z.union([z.literal(""), z.url({ protocol: /^https?$/, error: "Enter a full address starting with https://" })]);

export const websiteSettingsSchema = z.object({
  showStats: z.boolean(),
  stats: z.object({ students: figure, questions: figure, exams: figure, assessments: figure }),
  testimonials: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Enter the student's name.").max(80),
        exam: z.string().trim().max(120).default(""),
        review: z.string().trim().min(1, "Enter the review.").max(600),
        photoPath: z.string().regex(/^branding\/[\w.-]+$/).nullable().default(null),
        approved: z.boolean().default(false),
      })
    )
    .max(30),
  social: z.object({ facebook: link, instagram: link, youtube: link, x: link, linkedin: link }),
});

export const paymentSettingsSchema = z.object({
  mode: z.enum(["test", "live"]),
  keyId: z.string().trim().max(60).optional().default(""),
  fees: z.object({
    single: z.coerce.number().positive(),
    series: z.coerce.number().positive(),
    complete: z.coerce.number().positive(),
  }),
});

export const smtpSettingsSchema = z.object({
  host: z.string().trim().max(190),
  port: z.coerce.number().int().min(1).max(65535),
  encryption: z.enum(["SSL", "TLS"]),
  username: z.string().trim().max(190),
  fromName: z.string().trim().max(120),
});

export const examRulesSchema = z.object({
  defaultDuration: z.coerce.number().int().min(1).max(600),
  positiveMarks: z.coerce.number().min(0).max(100),
  negativeMarks: z.coerce.number().min(0).max(100),
  autoSave: z.enum(["every_answer", "every_15s"]),
  maxTabSwitchWarnings: z.coerce.number().int().min(0).max(50),
  allowResume: z.boolean(),
  autoSubmitOnTimeUp: z.boolean(),
  requireResultApproval: z.boolean(),
});

export const scorecardSettingsSchema = z.object({
  signatoryTitle: z.string().trim().min(1).max(120),
  signatoryName: z.string().trim().max(120).optional().default(""),
  showPercentile: z.boolean(),
  showCategoryRank: z.boolean(),
  watermark: z.string().trim().max(40).default("MODEL EXAMINATION"),
  logoPath: z.string().max(255).nullable().optional(),
  signaturePath: z.string().max(255).nullable().optional(),
});

export const adminUserSchema = z.object({
  name: z.string().trim().min(1, "Enter the name.").max(150),
  email: z.email("Enter a valid email."),
  role: z.enum(["super_admin", "exam_controller", "accounts"]),
  status: z.enum(["active", "inactive", "blocked", "pending"]).optional(),
});
