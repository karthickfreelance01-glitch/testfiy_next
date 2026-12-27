import { api, paginated, parseQuery } from "@/lib/api";
import { listPayments } from "@/services/payment.service";
import { paymentFilterSchema } from "@/validations/admin";

export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, paymentFilterSchema);
    const { rows, total, summary } = await listPayments(q);
    return paginated(rows, total, q.page, q.pageSize, { summary });
  },
  { auth: "admin", permission: "payments.view" }
);
