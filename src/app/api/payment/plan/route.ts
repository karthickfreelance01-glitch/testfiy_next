import { api, parseBody } from "@/lib/api";
import { changePlan } from "@/services/payment.service";
import { changePlanSchema } from "@/validations/student";

export const POST = api(
  async ({ req, student }) => {
    const { planCode } = await parseBody(req, changePlanSchema);
    const order = await changePlan(student!, planCode);
    return { orderId: order.orderId };
  },
  { auth: "student", allowPending: true }
);
