import { api, parseQuery } from "@/lib/api";
import { csvResponse } from "@/lib/csv";
import { fmtDateTime } from "@/lib/format";
import { listPayments } from "@/services/payment.service";
import { paymentFilterSchema } from "@/validations/admin";

export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, paymentFilterSchema);
    const { rows } = await listPayments({ ...q, page: 1, pageSize: 100000 });
    return csvResponse(
      `payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Date", "Reg. No.", "Student", "Email", "Transaction ID", "Order ID", "Invoice", "Plan", "Method", "Taxable", "CGST", "SGST", "Amount", "Status", "Refunded", "Refund reason"],
      rows.map((p) => [fmtDateTime(p.paidAt ?? p.createdAt), p.student?.regNo, p.student?.name, p.student?.email, p.paymentId, p.orderId, p.invoiceNo, p.plan?.name, p.methodLabel, p.taxableAmount, p.cgst, p.sgst, p.amount, p.status, p.refundAmount, p.refundReason])
    );
  },
  { auth: "admin", permission: "payments.view" }
);
