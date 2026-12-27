import { api, parseBody } from "@/lib/api";
import { serializePayment, simulatePayment } from "@/services/payment.service";
import { simulatePaymentSchema } from "@/validations/student";

/** Demo checkout (PAYMENT_MODE=simulated only). */
export const POST = api(
  async ({ req, student }) => {
    const input = await parseBody(req, simulatePaymentSchema);
    const { status, payment } = await simulatePayment(student!, input);
    return { status, payment: serializePayment(payment) };
  },
  { auth: "student", allowPending: true }
);
