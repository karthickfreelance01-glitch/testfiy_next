import { api } from "@/lib/api";
import { handleRazorpayWebhook } from "@/services/payment.service";

/** Razorpay server-to-server webhook; authenticated by its HMAC signature. */
export const POST = api(
  async ({ req }) => handleRazorpayWebhook(await req.text(), req.headers.get("x-razorpay-signature")),
  { auth: "public", skipOriginCheck: true }
);
