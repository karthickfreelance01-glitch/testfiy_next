import "server-only";
import { z } from "zod";

/**
 * Server-side environment, validated once. Never import this module from a
 * client component: it holds secrets (database URL, auth and gateway keys).
 */
const schema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DB_SSL: z.string().optional().default("false"),
  DB_LOGGING: z.string().optional().default("false"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  SCORECARD_SECRET: z.string().min(16),
  APP_URL: z.string().url().default("http://localhost:3000"),
  PAYMENT_MODE: z.enum(["simulated", "razorpay"]).default("simulated"),
  RAZORPAY_KEY_ID: z.string().optional().default(""),
  RAZORPAY_KEY_SECRET: z.string().optional().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().default(465),
  SMTP_SECURE: z.string().optional().default("true"),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("Testify NEET Exam Cell <exams@macnusneet.in>"),
  NODE_ENV: z.string().optional().default("development"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProduction = () => env().NODE_ENV === "production";
