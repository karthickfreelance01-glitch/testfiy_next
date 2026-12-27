import { api } from "@/lib/api";
import { getCheckout } from "@/services/payment.service";

export const GET = api(async ({ student, user }) => getCheckout(student!, user!), { auth: "student", allowPending: true });
