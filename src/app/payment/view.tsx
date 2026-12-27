"use client";

import { Building, Check, CircleCheckBig, CreditCard, Landmark, Lock, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApi, useAction } from "@/hooks/use-api";
import { http, type ApiClientError } from "@/lib/client";
import { fmtDate, fmtMobile, inr } from "@/lib/format";
import { useToast } from "@/components/providers";
import { useInstitution } from "@/components/site";
import { Async, Avatar, Brand, Modal, Pill, Select, Spinner } from "@/components/ui";

interface Checkout {
  alreadyPaid: boolean;
  mode?: "simulated" | "razorpay";
  keyId?: string | null;
  order?: { id: number; orderId: string; amount: number; taxableAmount: number; cgst: number; sgst: number; description: string | null; planId: number | null };
  plans?: { id: number; code: string; name: string; price: number; description: string | null }[];
  student?: { name: string; email: string; mobile: string; regNo: string; preferredSession: { exam?: string; batch?: string; date: string } | null };
}

type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global {
  interface Window { Razorpay?: RazorpayCtor }
}

function loadRazorpay(): Promise<RazorpayCtor> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve(window.Razorpay);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error("Checkout failed to load.")));
    s.onerror = () => reject(new Error("Could not load the payment checkout. Check your connection."));
    document.body.appendChild(s);
  });
}

const METHODS = [
  { key: "upi", label: "UPI / QR", icon: Smartphone },
  { key: "card", label: "Card", icon: CreditCard },
  { key: "netbanking", label: "Net banking", icon: Landmark },
  { key: "wallet", label: "Wallet", icon: Wallet },
] as const;

export default function PaymentView() {
  const router = useRouter();
  const toast = useToast();
  const inst = useInstitution();
  const state = useApi<Checkout>("/api/payment/checkout");
  const { run, busy } = useAction();
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    if (state.data?.alreadyPaid) router.replace("/payment/success");
  }, [state.data, router]);

  const changePlan = (code: string) =>
    run("plan", async () => {
      try {
        await http.post("/api/payment/plan", { planCode: code });
        await state.reload();
        toast.info("Plan updated", "The amount has been updated.");
      } catch (e) {
        toast.error("Could not change plan", (e as Error).message);
      }
    });

  const simulate = (method: string, outcome: "success" | "failure") =>
    run("pay", async () => {
      const d = state.data!;
      try {
        const r = await http.post<{ status: string }>("/api/payment/simulate", { orderId: d.order!.orderId, method, outcome });
        if (r.status === "captured") router.replace("/payment/success");
        else {
          setDemo(false);
          toast.error("Payment failed", "The bank declined the transaction. No amount was deducted. Please try again.");
          await state.reload();
        }
      } catch (e) {
        setDemo(false);
        toast.error("Payment failed", (e as ApiClientError).message);
        await state.reload();
      }
    });

  const payRazorpay = () =>
    run("pay", async () => {
      const d = state.data!;
      try {
        const Razorpay = await loadRazorpay();
        const rzp = new Razorpay({
          key: d.keyId,
          order_id: d.order!.orderId,
          amount: Math.round(d.order!.amount * 100),
          currency: "INR",
          name: inst?.name ?? "NEET Model Examination",
          description: d.order!.description ?? "Examination fee",
          prefill: { name: d.student!.name, email: d.student!.email, contact: d.student!.mobile },
          theme: { color: "#0b2558" },
          handler: async (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
            try {
              const r = await http.post<{ status: string }>("/api/payment/verify", resp);
              if (r.status === "captured") router.replace("/payment/success");
              else toast.warn("Payment pending", "We are confirming your payment with the bank.");
            } catch (e) {
              toast.error("Payment could not be verified", (e as Error).message);
              await state.reload();
            }
          },
        });
        rzp.on("payment.failed", (r) => {
          toast.error("Payment failed", r.error?.description ?? "The transaction was declined. Please try again.");
        });
        rzp.open();
      } catch (e) {
        toast.error("Checkout unavailable", (e as Error).message);
      }
    });

  return (
    <div className="min-h-screen bg-bg">
      <nav className="site-nav py-2">
        <div className="container-x flex items-center justify-between">
          <Brand name={inst?.shortName ?? "NEET Model"} sub={inst?.tagline ?? "Model Examination"} logoUrl={inst?.logoUrl} />
          <span className="text-sm text-ink-3 flex items-center gap-1">
            <Lock className="w-4 h-4 text-teal" /> Secure checkout
          </span>
        </div>
      </nav>
      <div className="container-x py-10" style={{ maxWidth: 980 }}>
        <div className="stepper">
          <div className="s done">
            <b>
              <Check className="w-3.5 h-3.5" />
            </b>{" "}
            Registration
          </div>
          <div className="bar" />
          <div className="s active">
            <b>2</b> Payment
          </div>
          <div className="bar" />
          <div className="s">
            <b>3</b> Confirmation
          </div>
          <div className="bar" />
          <div className="s">
            <b>4</b> Activate account
          </div>
        </div>
        <Async state={state}>
          {(d) =>
            d.alreadyPaid || !d.order || !d.student ? (
              <div className="py-12 text-center text-ink-3">
                <Spinner /> Redirecting…
              </div>
            ) : (
              <>
                <div className="alert mb-6 !items-center" style={{ background: "var(--color-teal-soft)", color: "var(--color-ink)" }}>
                  <CircleCheckBig className="!w-6 !h-6 text-teal" />
                  <div>
                    <b>Registration saved.</b> Your registration number is <b className="text-navy-800">{d.student.regNo}</b>. Pay the fee to confirm your seat.
                  </div>
                </div>
                <div className="grid lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7">
                    <div className="card-x">
                      <div className="card-x-head">
                        <h5>Candidate details</h5>
                      </div>
                      <div className="card-x-body">
                        <div className="flex gap-4 items-center mb-6">
                          <Avatar name={d.student.name} size="lg" />
                          <div>
                            <h5 className="mb-0">{d.student.name}</h5>
                            <div className="text-ink-3 text-sm">
                              {d.student.email} · {fmtMobile(d.student.mobile)}
                            </div>
                          </div>
                        </div>
                        <dl className="kv">
                          <dt>Registration No.</dt>
                          <dd>{d.student.regNo}</dd>
                          <dt>Plan</dt>
                          <dd>
                            <Select className="form-select-sm max-w-xs" value={d.plans?.find((p) => p.id === d.order!.planId)?.code ?? ""} onChange={(e) => void changePlan(e.target.value)} disabled={!!busy}>
                              {d.plans?.map((p) => (
                                <option key={p.code} value={p.code}>
                                  {p.name} — {inr(p.price)}
                                </option>
                              ))}
                            </Select>
                          </dd>
                          <dt>First exam</dt>
                          <dd>{d.student.preferredSession ? `${d.student.preferredSession.exam} · ${d.student.preferredSession.batch} · ${fmtDate(d.student.preferredSession.date)}` : "Assigned after payment"}</dd>
                        </dl>
                      </div>
                    </div>
                    <div className="card-x card-x-body mt-6">
                      <h6 className="mb-3">Accepted payment methods</h6>
                      <div className="flex flex-wrap gap-2">
                        <Pill className="!py-2 !px-3">
                          <Smartphone /> UPI
                        </Pill>
                        <Pill className="!py-2 !px-3">
                          <CreditCard /> Debit / Credit card
                        </Pill>
                        <Pill className="!py-2 !px-3">
                          <Building /> Net banking
                        </Pill>
                        <Pill className="!py-2 !px-3">
                          <Wallet /> Wallets
                        </Pill>
                      </div>
                    </div>
                  </div>
                  <div className="lg:col-span-5">
                    <div className="card-x">
                      <div className="card-x-head">
                        <h5>Payment summary</h5>
                        <Pill tone="gold" dot>
                          Unpaid
                        </Pill>
                      </div>
                      <div className="card-x-body">
                        <Row label="Examination fee" value={inr(d.order.taxableAmount, 2)} />
                        <Row label="CGST (9%)" value={inr(d.order.cgst, 2)} />
                        <Row label="SGST (9%)" value={inr(d.order.sgst, 2)} />
                        <hr className="border-line my-3" />
                        <div className="flex justify-between items-center mb-6">
                          <b>Total</b>
                          <span className="font-head font-extrabold text-3xl text-navy-800">{inr(d.order.amount, 2)}</span>
                        </div>
                        <button type="button" className="btn btn-navy btn-lg w-full" disabled={!!busy} onClick={() => (d.mode === "razorpay" ? void payRazorpay() : setDemo(true))}>
                          {busy === "pay" ? <Spinner /> : <Lock />} Pay {inr(d.order.amount)} securely
                        </button>
                        <div className="text-center mt-3">
                          <small className="text-ink-3">
                            {d.mode === "razorpay" ? (
                              <>
                                Payments by <b>Razorpay</b>
                              </>
                            ) : (
                              <b>Demo checkout</b>
                            )}{" "}
                            · Order ID <code>{d.order.orderId}</code>
                          </small>
                        </div>
                        <div className="bg-bg rounded-xl p-3 mt-4 text-sm text-ink-2 flex gap-2">
                          <ShieldCheck className="w-4 h-4 text-teal shrink-0 mt-0.5" /> Your exam access turns on only after our server has checked the payment.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <Modal open={demo} onClose={() => setDemo(false)} title={`Pay ${inr(d.order.amount)}`} size="sm" locked={busy === "pay"}>
                  {busy === "pay" ? (
                    <div className="text-center py-6">
                      <Spinner className="!w-8 !h-8 text-navy-500 mb-3" />
                      <div className="font-semibold">Verifying payment on server…</div>
                      <small className="text-ink-3">Please do not close this window</small>
                    </div>
                  ) : (
                    <>
                      <div className="ls-up text-ink-3 mb-3">Choose a payment method (demo mode)</div>
                      <div className="grid gap-2">
                        {METHODS.map((m) => (
                          <div key={m.key} className="flex gap-2">
                            <button type="button" className="btn btn-ghost flex-1 !justify-start" onClick={() => void simulate(m.key, "success")}>
                              <m.icon className="text-navy-800" /> {m.label} <span className="ml-auto text-xs text-teal">Success</span>
                            </button>
                            <button type="button" className="btn btn-ghost-rose btn-sm" onClick={() => void simulate(m.key, "failure")} title="Simulate a declined payment">
                              Fail
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="text-xs text-ink-3 mt-4">Demo mode is on (PAYMENT_MODE=simulated). Set PAYMENT_MODE=razorpay with your keys to take real payments.</p>
                    </>
                  )}
                </Modal>
              </>
            )
          }
        </Async>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm mb-2">
      <span className="text-ink-2">{label}</span>
      <span>{value}</span>
    </div>
  );
}
