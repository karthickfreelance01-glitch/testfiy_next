import { z } from "zod";

export const GENDER_OPTIONS = ["Male", "Female", "Transgender"] as const;
export const CATEGORY_OPTIONS = ["General", "OBC-NCL", "SC", "ST", "EWS"] as const;
export const STATE_OPTIONS = [
  "Tamil Nadu",
  "Kerala",
  "Karnataka",
  "Andhra Pradesh",
  "Telangana",
  "Puducherry",
  "Maharashtra",
  "Other",
] as const;

const trimmed = (max: number, label: string) =>
  z.string().trim().min(1, `Enter the ${label}.`).max(max, `${label} is too long.`);
export const mobileField = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, "Enter a 10-digit mobile number.");
export const passwordField = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Password is too long.");
const dateField = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Enter your email or registration number."),
  password: z.string().min(1, "Enter your password."),
  role: z.enum(["student", "admin"]),
  remember: z.boolean().optional().default(true),
});

export const registerSchema = z
  .object({
    name: trimmed(150, "student's full name"),
    dob: dateField,
    gender: z.enum(GENDER_OPTIONS, { message: "Select a gender." }),
    category: z.enum(CATEGORY_OPTIONS, { message: "Select a category." }),
    nationality: z.string().trim().max(60).optional().default("Indian"),
    fatherName: trimmed(150, "father's name"),
    motherName: trimmed(150, "mother's name"),
    email: z.email("Enter a valid email address.").max(190),
    mobile: mobileField,
    state: z.enum(STATE_OPTIONS, { message: "Select a state." }),
    city: trimmed(80, "city"),
    address: trimmed(500, "address"),
    planCode: z.enum(["single", "series", "complete"], { message: "Select a fee plan." }),
    preferredSessionId: z.coerce.number().int().positive().optional(),
    password: passwordField,
    confirmPassword: z.string(),
    agree: z.literal(true, { message: "Accept the terms to continue." }),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((d) => {
    const age = (Date.now() - new Date(d.dob).getTime()) / (365.25 * 864e5);
    return age >= 12 && age <= 40;
  }, { message: "Enter the date of birth from your Class X certificate.", path: ["dob"] });

export const setPasswordSchema = z
  .object({ token: z.string().min(20), password: passwordField, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });

export const forgotPasswordSchema = z.object({ email: z.email("Enter a valid email address.") });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password."), password: passwordField, confirmPassword: z.string() })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] })
  .refine((d) => d.password !== d.currentPassword, { message: "Choose a password you have not used here.", path: ["password"] });

export const PHOTO_MAX_BYTES = 200 * 1024;
export const IMAGE_MAX_BYTES = 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
