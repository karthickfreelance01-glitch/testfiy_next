import { z } from "zod";
import { CATEGORY_OPTIONS, GENDER_OPTIONS, mobileField } from "./auth";

/** Student self-service forms (My Profile, checkout, exam hall). */

export const profilePersonalSchema = z.object({
  gender: z.enum(GENDER_OPTIONS, { message: "Select a gender." }),
  category: z.enum(CATEGORY_OPTIONS, { message: "Select a category." }),
  fatherName: z.string().trim().min(1, "Enter your father's name.").max(150),
  motherName: z.string().trim().min(1, "Enter your mother's name.").max(150),
});

export const profileContactSchema = z.object({
  email: z.email("Enter a valid email address.").max(190),
  mobile: mobileField,
  state: z.string().trim().min(1, "Select a state.").max(60),
  city: z.string().trim().min(1, "Enter your city.").max(80),
  address: z.string().trim().min(1, "Enter your address.").max(500),
});

export const changePlanSchema = z.object({ planCode: z.enum(["single", "series", "complete"]) });

export const simulatePaymentSchema = z.object({
  orderId: z.string().min(1),
  method: z.enum(["upi", "card", "netbanking", "wallet"]),
  outcome: z.enum(["success", "failure"]),
});

export const razorpayVerifySchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
  method: z.string().max(30).optional(),
});

export const saveAnswerSchema = z.object({
  questionId: z.coerce.number().int().positive(),
  /** Option index as displayed to the student (0-3), or null to clear. */
  selected: z.number().int().min(0).max(3).nullable().optional(),
  markedForReview: z.boolean().optional(),
});

export const examEventSchema = z.object({
  type: z.enum(["heartbeat", "tab_switch", "reconnect"]),
});
