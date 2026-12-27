import "server-only";
import crypto from "crypto";
import { QueryTypes, type Transaction } from "sequelize";
import { env } from "@/config/env";
import { getSequelize } from "@/config/database";

/**
 * Human-readable identifiers, matching the formats used in the prototype:
 *   Registration  NMX26-00142
 *   Invoice       INV-2026-0142
 *   Roll number   2603B03142   (YY + exam no. + batch code + last 3 of reg. no.)
 *   Scorecard     SC-NMX03-B03-000142
 *   Submission    SUB-NMX02-B02-00142-7F3A
 */

async function nextVal(seq: string, transaction?: Transaction): Promise<number> {
  const rows = await getSequelize().query<{ v: number }>(`SELECT nextval('${seq}')::int AS v`, {
    type: QueryTypes.SELECT,
    transaction,
  });
  return rows[0].v;
}

const yy = (d = new Date()) => String(d.getFullYear()).slice(-2);

export async function nextRegNo(transaction?: Transaction): Promise<string> {
  const n = await nextVal("student_reg_no_seq", transaction);
  return `NMX${yy()}-${String(n).padStart(5, "0")}`;
}

export async function nextInvoiceNo(transaction?: Transaction): Promise<string> {
  const n = await nextVal("invoice_no_seq", transaction);
  return `INV-${new Date().getFullYear()}-${String(n).padStart(4, "0")}`;
}

/** "NMX-03" -> "03" (digits of the exam code, last two). */
const examNumber = (examCode: string) => (examCode.replace(/\D/g, "") || "00").slice(-2).padStart(2, "0");
const compactCode = (examCode: string) => examCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
const regDigits = (regNo: string) => regNo.replace(/\D/g, "").slice(-5);

export const rollNumber = (examCode: string, batchCode: string, regNo: string, at = new Date()) =>
  `${yy(at)}${examNumber(examCode)}${batchCode}${regDigits(regNo).slice(-3)}`;

export const scorecardNumber = (examCode: string, batchCode: string, regNo: string) =>
  `SC-${compactCode(examCode)}-${batchCode}-${regDigits(regNo).padStart(6, "0")}`;

export const submissionCode = (examCode: string, batchCode: string, regNo: string) =>
  `SUB-${compactCode(examCode)}-${batchCode}-${regDigits(regNo)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

/** Verification hash printed on the scorecard (HMAC of its key facts). */
export function scorecardHash(scorecardNo: string, regNo: string, total: number): string {
  return crypto
    .createHmac("sha256", env().SCORECARD_SECRET)
    .update(`${scorecardNo}|${regNo}|${total}`)
    .digest("hex")
    .slice(0, 32)
    .toUpperCase();
}

/** Simulated gateway ids that look like Razorpay's (order_XXXX / pay_XXXX). */
export const fakeGatewayId = (prefix: "order" | "pay" | "rfnd") =>
  `${prefix}_${crypto.randomBytes(7).toString("base64url").replace(/[-_]/g, "x").slice(0, 12)}`;
