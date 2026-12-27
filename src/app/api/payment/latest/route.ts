import { api } from "@/lib/api";
import { db } from "@/models";
import { serializePayment } from "@/services/payment.service";

/** The student's most recent captured payment (payment-success page). */
export const GET = api(
  async ({ student, user }) => {
    const p = await db().Payment.findOne({ where: { studentId: student!.id, status: "captured" }, order: [["paidAt", "DESC"]], include: ["plan"] });
    return {
      payment: p ? serializePayment(p) : null,
      student: { name: user!.name, email: user!.email, regNo: student!.regNo, activated: !!user!.activatedAt },
    };
  },
  { auth: "student", allowPending: true }
);
