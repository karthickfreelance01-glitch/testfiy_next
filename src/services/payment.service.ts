import "server-only";
import crypto from "crypto";
import { Op, type Transaction, type WhereOptions } from "sequelize";
import { env } from "@/config/env";
import { AppError, badRequest, conflict, forbidden, notFound } from "@/lib/errors";
import { fmtDate, inr, numberToWords } from "@/lib/format";
import { splitGst } from "@/lib/gst";
import { fakeGatewayId, nextInvoiceNo } from "@/lib/ids";
import { can } from "@/lib/permissions";
import { db, type Payment, type Plan, type Student, type User } from "@/models";
import { audit } from "./audit.service";
import { sendTemplate } from "./email.service";
import { notifyAdmins, notifyUsers } from "./notification.service";
import { getSetting } from "./settings.service";

/**
 * Fee payments.
 *  - PAYMENT_MODE=simulated (default): the prototype's demo checkout. The
 *    student chooses a method and the outcome; no money moves.
 *  - PAYMENT_MODE=razorpay: real orders through the Razorpay REST API, HMAC
 *    signature verification on return and a signed webhook.
 * Capturing a payment issues the invoice, confirms the seat, assigns the batch
 * and sends the activation email.
 */

export const PAYMENT_METHODS = ["upi", "card", "netbanking", "wallet"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net banking",
  wallet: "Wallet",
};

const paymentMode = () => env().PAYMENT_MODE;

// ------------------------------------------------------------ Razorpay REST
async function razorpay<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const e = env();
  if (!e.RAZORPAY_KEY_ID || !e.RAZORPAY_KEY_SECRET) {
    throw new AppError(500, "CONFIGURATION_ERROR", "Razorpay keys are not configured.");
  }
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString("base64"),
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: { description?: string } };
  if (!res.ok) {
    throw new AppError(502, "GATEWAY_ERROR", json.error?.description ?? "The payment gateway rejected the request.");
  }
  return json;
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ------------------------------------------------------------------ orders
/** Create a fee order for a student's plan (status "created"). */
export async function createOrder(student: Student, plan: Plan, transaction?: Transaction): Promise<Payment> {
  const amount = Number(plan.price);
  const gst = splitGst(amount);
  let orderId = fakeGatewayId("order");
  let gatewayPayload: Record<string, unknown> | null = null;
  if (paymentMode() === "razorpay") {
    const order = await razorpay<{ id: string }>("/orders", {
      amount: Math.round(amount * 100),
      currency: "INR",
      receipt: student.regNo,
      notes: { regNo: student.regNo, plan: plan.code },
    });
    orderId = order.id;
    gatewayPayload = { order };
  }
  return db().Payment.create(
    {
      studentId: student.id,
      planId: plan.id,
      description: `${plan.name} · NEET Model Examination`,
      orderId,
      paymentId: null,
      invoiceNo: null,
      amount,
      taxableAmount: gst.taxable,
      cgst: gst.cgst,
      sgst: gst.sgst,
      method: null,
      gateway: "razorpay",
      mode: paymentMode(),
      failureReason: null,
      paidAt: null,
      refundAmount: null,
      refundReason: null,
      refundId: null,
      refundedAt: null,
      refundedBy: null,
      gatewayPayload,
    },
    { transaction }
  );
}

/** Data for the checkout page: the open order (a new one after a failure). */
export async function getCheckout(student: Student, user: User) {
  const { Payment: P, Plan } = db();
  if (student.paymentStatus === "paid") {
    const paid = await P.findOne({ where: { studentId: student.id, status: "captured" }, order: [["paidAt", "DESC"]] });
    return { alreadyPaid: true, invoiceNo: paid?.invoiceNo ?? null, paymentId: paid?.id ?? null };
  }
  let order = await P.findOne({ where: { studentId: student.id, status: "created" }, order: [["createdAt", "DESC"]] });
  const plan = (student.planId && (await Plan.findByPk(student.planId))) || (await Plan.findOne({ where: { code: "series" } }));
  if (!plan) throw notFound("Fee plan");
  if (!order) order = await createOrder(student, plan);
  const plans = await Plan.findAll({ where: { isActive: true }, order: [["sortOrder", "ASC"]] });
  const preferred = student.preferredSessionId
    ? await db().ExamSession.findByPk(student.preferredSessionId, { include: ["exam", "batch"] })
    : null;
  return {
    alreadyPaid: false,
    mode: paymentMode(),
    keyId: paymentMode() === "razorpay" ? env().RAZORPAY_KEY_ID : null,
    order: {
      id: order.id,
      orderId: order.orderId,
      amount: Number(order.amount),
      taxableAmount: Number(order.taxableAmount),
      cgst: Number(order.cgst),
      sgst: Number(order.sgst),
      description: order.description,
      planId: order.planId,
    },
    plans: plans.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.price), description: p.description })),
    student: {
      name: user.name,
      email: user.email,
      mobile: student.mobile,
      regNo: student.regNo,
      preferredSession: preferred
        ? { exam: preferred.exam?.title, batch: preferred.batch?.name, date: preferred.scheduledDate }
        : null,
    },
  };
}

/** Switch the plan before paying (re-prices the open order). */
export async function changePlan(student: Student, planCode: string) {
  if (student.paymentStatus === "paid") throw conflict("The fee is already paid.");
  const { Plan, Payment: P } = db();
  const plan = await Plan.findOne({ where: { code: planCode, isActive: true } });
  if (!plan) throw badRequest("The selected plan is not available.");
  await P.update({ status: "failed", failureReason: "Plan changed before payment" }, {
    where: { studentId: student.id, status: "created" },
  });
  await student.update({ planId: plan.id });
  return createOrder(student, plan);
}

async function findOpenOrder(student: Student, orderId: string) {
  const order = await db().Payment.findOne({ where: { orderId, studentId: student.id } });
  if (!order) throw notFound("Payment order");
  return order;
}

// ----------------------------------------------------------------- capture
/** Idempotent: capturing an already-captured order returns it unchanged. */
export async function capturePayment(
  payment: Payment,
  info: { paymentId: string; method: string | null; signatureVerified: boolean; payload?: Record<string, unknown> }
) {
  const { sequelize, Student: S, User: U, ExamSession, Batch } = db();
  let activationNeeded = false;
  let captured = false;

  await sequelize.transaction(async (transaction) => {
    const p = await db().Payment.findByPk(payment.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!p) throw notFound("Payment");
    if (p.status === "captured") return;
    if (p.status === "refunded") throw conflict("This payment was refunded.");

    const student = await S.findByPk(p.studentId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!student) throw notFound("Student");
    const user = await U.findByPk(student.userId, { transaction });
    if (!user) throw notFound("User");

    await p.update(
      {
        status: "captured",
        paymentId: info.paymentId,
        method: info.method,
        signatureVerified: info.signatureVerified,
        paidAt: new Date(),
        failureReason: null,
        invoiceNo: await nextInvoiceNo(transaction),
        gatewayPayload: { ...(p.gatewayPayload ?? {}), ...(info.payload ?? {}) },
      },
      { transaction }
    );

    // Seat confirmation: batch from the preferred session (if it still has room).
    let batchId = student.batchId;
    if (!batchId) {
      const session = student.preferredSessionId
        ? await ExamSession.findByPk(student.preferredSessionId, { transaction })
        : await ExamSession.findOne({
            where: { status: "scheduled", registrationOpen: true },
            order: [["scheduledDate", "ASC"]],
            transaction,
          });
      if (session) {
        const batch = await Batch.findByPk(session.batchId, { transaction });
        const filled = batch ? await S.count({ where: { batchId: batch.id }, transaction }) : 0;
        if (batch && filled < batch.capacity) batchId = batch.id;
      }
    }
    await student.update(
      {
        paymentStatus: "paid",
        batchId,
        batchAssignedAt: batchId && !student.batchId ? new Date() : student.batchAssignedAt,
      },
      { transaction }
    );
    if (user.status === "pending") await user.update({ status: "active" }, { transaction });
    activationNeeded = !user.activatedAt;

    await notifyUsers(
      [user.id],
      {
        type: "payment.success",
        title: "Payment successful",
        message: `${inr(p.amount)} received. Invoice ${p.invoiceNo} is ready to download.`,
        icon: "badge-check",
        tone: "green",
        link: "/student/payments",
      },
      transaction
    );
    await notifyAdmins(
      {
        type: "payment.received",
        title: "Payment received",
        message: `${user.name} (${student.regNo}) paid ${inr(p.amount)}`,
        icon: "indian-rupee",
        tone: "green",
        link: "/admin/payments",
      },
      transaction
    );
    await audit({
      action: "payment.captured",
      message: `Payment ${info.paymentId} captured for ${student.regNo} (${inr(p.amount)})`,
      actor: user,
      entityType: "payment",
      entityId: p.id,
      level: "success",
      transaction,
    });
    captured = true;
  });

  const fresh = await db().Payment.findByPk(payment.id, {
    include: [{ model: S, as: "student", include: [{ model: U, as: "user" }] }],
  });
  if (captured && fresh?.student?.user) {
    const u = fresh.student.user;
    void sendTemplate("payment.success", u.email, {
      name: u.name,
      amount: inr(fresh.amount),
      reg_no: fresh.student.regNo,
      txn_id: fresh.paymentId,
      invoice_no: fresh.invoiceNo,
    }).catch(() => {});
    if (activationNeeded) {
      const { sendActivation } = await import("./auth.service");
      u.student = fresh.student;
      void sendActivation(u).catch(() => {});
    }
  }
  return fresh!;
}

export async function failPayment(payment: Payment, reason: string, method: string | null, payload?: Record<string, unknown>) {
  if (payment.status !== "created") return payment;
  const { Student: S, User: U } = db();
  await payment.update({
    status: "failed",
    failureReason: reason,
    method,
    gatewayPayload: { ...(payment.gatewayPayload ?? {}), ...(payload ?? {}) },
  });
  const student = await S.findByPk(payment.studentId, { include: [{ model: U, as: "user" }] });
  if (student && student.paymentStatus !== "paid") {
    await student.update({ paymentStatus: "failed" });
    if (student.user) {
      await notifyUsers([student.user.id], {
        type: "payment.failed",
        title: "Payment failed",
        message: `Your payment of ${inr(payment.amount)} could not be completed. No amount was deducted.`,
        icon: "circle-alert",
        tone: "rose",
        link: "/payment",
      });
      void sendTemplate("payment.failed", student.user.email, {
        name: student.user.name,
        amount: inr(payment.amount),
        reg_no: student.regNo,
      }).catch(() => {});
    }
  }
  await audit({
    action: "payment.failed",
    message: `Payment failed for order ${payment.orderId}: ${reason}`,
    entityType: "payment",
    entityId: payment.id,
    level: "warning",
  });
  return payment;
}

/** Demo checkout outcome (simulated mode only). */
export async function simulatePayment(
  student: Student,
  input: { orderId: string; method: PaymentMethod; outcome: "success" | "failure" }
) {
  if (paymentMode() !== "simulated") throw forbidden("Simulated payments are disabled.");
  const order = await findOpenOrder(student, input.orderId);
  if (order.status === "captured") return { status: "captured" as const, payment: order };
  if (order.status !== "created") throw conflict("This order is closed. Start a new payment.");
  if (input.outcome === "failure") {
    await failPayment(order, "Payment declined by the bank (simulated)", input.method);
    return { status: "failed" as const, payment: order };
  }
  const payment = await capturePayment(order, {
    paymentId: fakeGatewayId("pay"),
    method: input.method,
    signatureVerified: true,
    payload: { simulated: true },
  });
  return { status: "captured" as const, payment };
}

/** Razorpay Checkout success handler: verify the signature, then capture. */
export async function verifyRazorpayPayment(
  student: Student,
  input: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string; method?: string }
) {
  if (paymentMode() !== "razorpay") throw forbidden("Razorpay is not enabled.");
  const order = await findOpenOrder(student, input.razorpay_order_id);
  const expected = crypto
    .createHmac("sha256", env().RAZORPAY_KEY_SECRET)
    .update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`)
    .digest("hex");
  if (!safeEqual(expected, input.razorpay_signature)) {
    await failPayment(order, "Signature verification failed", input.method ?? null);
    throw badRequest("Payment verification failed. If money was deducted it will be refunded automatically.");
  }
  return capturePayment(order, {
    paymentId: input.razorpay_payment_id,
    method: input.method ?? null,
    signatureVerified: true,
  });
}

/** Razorpay webhook (payment.captured / payment.failed / refund.processed). */
export async function handleRazorpayWebhook(rawBody: string, signature: string | null) {
  const secret = env().RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw forbidden("Webhook secret is not configured.");
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  if (!signature || !safeEqual(expected, signature)) throw forbidden("Invalid webhook signature.");

  const event = JSON.parse(rawBody) as {
    event: string;
    payload?: { payment?: { entity?: { id: string; order_id: string; method?: string; error_description?: string } } };
  };
  const entity = event.payload?.payment?.entity;
  if (!entity?.order_id) return { ignored: true };
  const order = await db().Payment.findOne({ where: { orderId: entity.order_id } });
  if (!order) return { ignored: true };

  if (event.event === "payment.captured") {
    await capturePayment(order, { paymentId: entity.id, method: entity.method ?? null, signatureVerified: true, payload: { webhook: event.event } });
  } else if (event.event === "payment.failed") {
    await failPayment(order, entity.error_description ?? "Payment failed at the gateway", entity.method ?? null, { webhook: event.event });
  }
  return { ok: true };
}

// --------------------------------------------------------- admin utilities
/** Re-check a payment: with Razorpay, fetch its live status; otherwise report the stored verification. */
export async function reverifyPayment(admin: User, id: number, ip: string) {
  const payment = await db().Payment.findByPk(id);
  if (!payment) throw notFound("Payment");
  let gatewayStatus: string | null = null;
  if (payment.mode === "razorpay" && payment.paymentId) {
    const e = env();
    const res = await fetch(`https://api.razorpay.com/v1/payments/${payment.paymentId}`, {
      headers: { Authorization: "Basic " + Buffer.from(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`).toString("base64") },
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as { status?: string };
    gatewayStatus = json.status ?? null;
    if (gatewayStatus === "captured" && payment.status === "created") {
      await capturePayment(payment, { paymentId: payment.paymentId, method: payment.method, signatureVerified: true, payload: { reverified: true } });
    }
  }
  await audit({ action: "payment.reverified", message: `Payment ${payment.paymentId ?? payment.orderId} re-verified`, actor: admin, entityType: "payment", entityId: id, ip });
  return { status: payment.status, signatureVerified: payment.signatureVerified, gatewayStatus, mode: payment.mode };
}

export async function resendReceipt(admin: User, id: number, ip: string) {
  const { Payment: P, Student: S, User: U } = db();
  const p = await P.findByPk(id, { include: [{ model: S, as: "student", include: [{ model: U, as: "user" }] }] });
  if (!p?.student?.user) throw notFound("Payment");
  if (p.status !== "captured") throw conflict("Receipts are sent for successful payments only.");
  await sendTemplate("payment.success", p.student.user.email, {
    name: p.student.user.name,
    amount: inr(p.amount),
    reg_no: p.student.regNo,
    txn_id: p.paymentId,
    invoice_no: p.invoiceNo,
  });
  await audit({ action: "payment.receipt_sent", message: `Receipt ${p.invoiceNo} re-sent to ${p.student.user.email}`, actor: admin, entityType: "payment", entityId: id, ip });
}

// ------------------------------------------------------------------ refunds
export async function refundPayment(
  admin: User,
  id: number,
  input: { amount: number; reason: string; revokeAccess: boolean },
  ip: string
) {
  const { sequelize, Payment: P, Student: S, User: U } = db();
  const payment = await P.findByPk(id, { include: [{ model: S, as: "student", include: [{ model: U, as: "user" }] }] });
  if (!payment) throw notFound("Payment");
  if (payment.status !== "captured") throw conflict("Only successful payments can be refunded.");
  if (input.amount > Number(payment.amount)) {
    throw badRequest("The refund cannot exceed the amount paid.", { amount: `At most ${inr(payment.amount)}` });
  }

  let refundId = fakeGatewayId("rfnd");
  if (payment.mode === "razorpay" && payment.paymentId) {
    const refund = await razorpay<{ id: string }>(`/payments/${payment.paymentId}/refund`, {
      amount: Math.round(input.amount * 100),
      notes: { reason: input.reason },
    });
    refundId = refund.id;
  }

  await sequelize.transaction(async (transaction) => {
    await payment.update(
      {
        status: "refunded",
        refundAmount: input.amount,
        refundReason: input.reason,
        refundId,
        refundedAt: new Date(),
        refundedBy: admin.id,
      },
      { transaction }
    );
    const student = payment.student!;
    await S.update({ paymentStatus: "refunded" }, { where: { id: student.id }, transaction });
    if (student.user) {
      if (input.revokeAccess) {
        await U.update(
          { status: "inactive", tokenVersion: student.user.tokenVersion + 1 },
          { where: { id: student.user.id }, transaction }
        );
      }
      await notifyUsers(
        [student.user.id],
        {
          type: "payment.refunded",
          title: "Refund processed",
          message: `${inr(input.amount)} has been refunded for invoice ${payment.invoiceNo}. It reaches your account in 5–7 working days.`,
          icon: "undo-2",
          tone: "gold",
          link: "/student/payments",
        },
        transaction
      );
    }
    await audit({
      action: "payment.refunded",
      message: `Refunded ${inr(input.amount)} on ${payment.invoiceNo} (${input.reason})`,
      actor: admin,
      entityType: "payment",
      entityId: payment.id,
      level: "warning",
      meta: { refundId, revokeAccess: input.revokeAccess },
      ip,
      transaction,
    });
  });
  return payment.reload();
}

// ------------------------------------------------------------------- views
export function serializePayment(p: Payment) {
  const s = p.student;
  return {
    id: p.id,
    orderId: p.orderId,
    paymentId: p.paymentId,
    invoiceNo: p.invoiceNo,
    description: p.description,
    amount: Number(p.amount),
    taxableAmount: Number(p.taxableAmount),
    cgst: Number(p.cgst),
    sgst: Number(p.sgst),
    method: p.method,
    methodLabel: p.method ? METHOD_LABELS[p.method] ?? p.method : null,
    status: p.status,
    mode: p.mode,
    failureReason: p.failureReason,
    paidAt: p.paidAt,
    createdAt: p.createdAt,
    refundAmount: p.refundAmount === null ? null : Number(p.refundAmount),
    refundReason: p.refundReason,
    refundId: p.refundId,
    refundedAt: p.refundedAt,
    plan: p.plan ? { id: p.plan.id, code: p.plan.code, name: p.plan.name } : null,
    student: s
      ? {
          id: s.id,
          regNo: s.regNo,
          name: s.user?.name ?? "",
          email: s.user?.email ?? "",
          mobile: s.mobile,
          avatarColor: s.user?.avatarColor ?? null,
        }
      : null,
  };
}

export async function listStudentPayments(student: Student) {
  const rows = await db().Payment.findAll({
    where: { studentId: student.id, status: { [Op.ne]: "created" } },
    include: ["plan"],
    order: [["createdAt", "DESC"]],
  });
  return rows.map(serializePayment);
}

export interface PaymentListQuery {
  page: number;
  pageSize: number;
  q: string;
  status?: string;
  method?: string;
  from?: string;
  to?: string;
  sort?: string;
  order: "asc" | "desc";
}

export async function listPayments(query: PaymentListQuery) {
  const { Payment: P, Student: S, User: U } = db();
  const where: WhereOptions = {};
  if (query.status && query.status !== "all") Object.assign(where, { status: query.status });
  if (query.method && query.method !== "all") Object.assign(where, { method: query.method });
  if (query.from || query.to) {
    Object.assign(where, {
      createdAt: {
        ...(query.from ? { [Op.gte]: new Date(`${query.from}T00:00:00+05:30`) } : {}),
        ...(query.to ? { [Op.lte]: new Date(`${query.to}T23:59:59+05:30`) } : {}),
      },
    });
  }
  if (query.q) {
    const like = `%${query.q}%`;
    Object.assign(where, {
      [Op.or]: [
        { paymentId: { [Op.iLike]: like } },
        { orderId: { [Op.iLike]: like } },
        { invoiceNo: { [Op.iLike]: like } },
        { "$student.reg_no$": { [Op.iLike]: like } },
        { "$student.user.name$": { [Op.iLike]: like } },
        { "$student.user.email$": { [Op.iLike]: like } },
      ],
    });
  }
  const sortable: Record<string, string> = { date: "createdAt", amount: "amount", status: "status", invoice: "invoiceNo" };
  const { rows, count } = await P.findAndCountAll({
    where,
    include: [
      { model: S, as: "student", required: true, paranoid: false, include: [{ model: U, as: "user", paranoid: false }] },
      "plan",
    ],
    order: [[sortable[query.sort ?? "date"] ?? "createdAt", query.order.toUpperCase()]],
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
    subQuery: false,
  });

  const startOfToday = new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) + "T00:00:00+05:30");
  const [collected, today, failed, refunds] = await Promise.all([
    P.sum("amount", { where: { status: "captured" } }),
    P.sum("amount", { where: { status: "captured", paidAt: { [Op.gte]: startOfToday } } }),
    P.count({ where: { status: "failed" } }),
    P.sum("refundAmount", { where: { status: "refunded" } }),
  ]);
  const paidCount = await P.count({ where: { status: "captured" } });
  return {
    rows: rows.map(serializePayment),
    total: count,
    summary: {
      collected: Number(collected ?? 0),
      today: Number(today ?? 0),
      paidCount,
      failed,
      refunds: Number(refunds ?? 0),
    },
  };
}

export async function getPayment(id: number) {
  const p = await db().Payment.findByPk(id, {
    include: [{ model: db().Student, as: "student", paranoid: false, include: [{ model: db().User, as: "user", paranoid: false }] }, "plan"],
  });
  if (!p) throw notFound("Payment");
  return serializePayment(p);
}

/** Invoice for a captured or refunded payment, for its student or an admin with payments.view. */
export async function getInvoice(key: string, viewer: User) {
  const { Payment: P, Student: S, User: U } = db();
  const where = /^\d+$/.test(key) ? { id: Number(key) } : { invoiceNo: key };
  const p = await P.findOne({
    where,
    include: [{ model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }, "batch"] }, "plan"],
  });
  if (!p || !p.invoiceNo) throw notFound("Invoice");
  const isOwner = viewer.student?.id === p.studentId;
  if (!isOwner && !(viewer.isAdmin && can(viewer.role, "payments.view"))) throw forbidden();
  const inst = await getSetting("institution");
  const s = p.student!;
  const total = Number(p.amount);
  return {
    ...serializePayment(p),
    institution: inst,
    billTo: {
      name: s.user?.name ?? "",
      regNo: s.regNo,
      email: s.user?.email ?? "",
      mobile: s.mobile,
      address: [s.address, s.city, s.state].filter(Boolean).join(", "),
      batch: s.batch?.name ?? null,
    },
    issuedOn: fmtDate(p.paidAt ?? p.createdAt),
    amountInWords: `Rupees ${numberToWords(total)} Only`,
    gstRate: 18,
  };
}

