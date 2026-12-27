import { api } from "@/lib/api";
import { getInvoice } from "@/services/payment.service";

/** Invoice by payment id or invoice number; for its student or admins with payments access. */
export const GET = api<{ key: string }>(async ({ params, user }) => getInvoice(decodeURIComponent(params.key), user!), {
  auth: "user",
});
