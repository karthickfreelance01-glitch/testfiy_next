import { z } from "zod";
import { api, intParam, parseBody } from "@/lib/api";
import { getPayment, refundPayment, resendReceipt, reverifyPayment, serializePayment } from "@/services/payment.service";
import { refundSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getPayment(intParam(params.id)), { auth: "admin", permission: "payments.view" });

/** { action: "refund", amount, reason, revokeAccess } | { action: "reverify" } | { action: "resend_receipt" } */
export const POST = api<P>(
  async ({ params, req, user, ip }) => {
    const id = intParam(params.id);
    const body = await parseBody(
      req,
      z.discriminatedUnion("action", [
        refundSchema.extend({ action: z.literal("refund") }),
        z.object({ action: z.literal("reverify") }),
        z.object({ action: z.literal("resend_receipt") }),
      ])
    );
    if (body.action === "refund") return serializePayment(await refundPayment(user!, id, body, ip));
    if (body.action === "reverify") return reverifyPayment(user!, id, ip);
    await resendReceipt(user!, id, ip);
    return { ok: true };
  },
  { auth: "admin", permission: "payments.manage" }
);
