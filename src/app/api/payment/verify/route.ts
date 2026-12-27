import { api, parseBody } from "@/lib/api";
import { serializePayment, verifyRazorpayPayment } from "@/services/payment.service";
import { razorpayVerifySchema } from "@/validations/student";

/** Razorpay Checkout handler callback: verifies the signature server-side. */
export const POST = api(
  async ({ req, student }) => {
    const payment = await verifyRazorpayPayment(student!, await parseBody(req, razorpayVerifySchema));
    return { status: payment.status, payment: serializePayment(payment) };
  },
  { auth: "student", allowPending: true }
);
