"use client";

import { ArrowRight, Check, Download, KeyRound, MailCheck } from "lucide-react";
import Link from "next/link";
import { useApi } from "@/hooks/use-api";
import { inr } from "@/lib/format";
import { useInstitution } from "@/components/site";
import { Async, Brand, EmptyState } from "@/components/ui";

interface Latest {
  payment: { invoiceNo: string | null; paymentId: string | null; amount: number; plan: { name: string } | null } | null;
  student: { name: string; email: string; regNo: string; activated: boolean };
}

export default function PaymentSuccessView() {
  const inst = useInstitution();
  const state = useApi<Latest>("/api/payment/latest");
  return (
    <div className="min-h-screen bg-bg">
      <nav className="site-nav py-2">
        <div className="container-x">
          <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
        </div>
      </nav>
      <div className="container-x py-10" style={{ maxWidth: 860 }}>
        <div className="stepper">
          {["Registration", "Payment"].map((s) => (
            <span key={s} className="contents">
              <div className="s done">
                <b>
                  <Check className="w-3.5 h-3.5" />
                </b>{" "}
                {s}
              </div>
              <div className="bar" />
            </span>
          ))}
          <div className="s active">
            <b>3</b> Confirmation
          </div>
          <div className="bar" />
          <div className="s">
            <b>4</b> Activate account
          </div>
        </div>
        <Async state={state}>
          {({ payment, student }) =>
            !payment ? (
              <div className="card-x">
                <EmptyState title="No confirmed payment yet" message="If you just paid, your bank may still be confirming it. Refresh in a minute." action={<Link href="/payment" className="btn btn-navy">Go to payment</Link>} />
              </div>
            ) : (
              <div className="card-x text-center p-6 md:p-12 fade-up">
                <div className="overlay-ico ico-green">
                  <Check />
                </div>
                <h2 className="font-extrabold text-3xl mb-2">Payment successful!</h2>
                <p className="text-ink-2 mb-6">
                  Your payment has been checked and your seat for the <b>{payment.plan?.name ?? "model examination"}</b> is confirmed.
                </p>
                <div className="grid md:grid-cols-2 gap-3 text-left mb-6">
                  {[
                    ["Registration No.", student.regNo],
                    ["Amount paid", inr(payment.amount, 2)],
                    ["Transaction ID", payment.paymentId ?? "—"],
                    ["Invoice No.", payment.invoiceNo ?? "—"],
                  ].map(([l, v]) => (
                    <div key={l} className="bg-bg rounded-xl p-3">
                      <small className="text-ink-3">{l}</small>
                      <div className="font-bold break-all">{v}</div>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-2 text-left mb-6 mx-auto text-sm" style={{ maxWidth: 520 }}>
                  <div className="flex gap-2">
                    <MailCheck className="w-4 h-4 text-teal shrink-0 mt-0.5" /> A payment confirmation and invoice have been sent to <b>{student.email}</b>
                  </div>
                  {!student.activated && (
                    <div className="flex gap-2">
                      <KeyRound className="w-4 h-4 text-teal shrink-0 mt-0.5" /> An account activation email with a secure link to set your password has been sent
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 justify-center">
                  {payment.invoiceNo && (
                    <Link href={`/invoice/${encodeURIComponent(payment.invoiceNo)}`} className="btn btn-ghost">
                      <Download /> Download invoice
                    </Link>
                  )}
                  <Link href="/student/dashboard" className="btn btn-navy">
                    Go to my dashboard <ArrowRight />
                  </Link>
                </div>
              </div>
            )
          }
        </Async>
      </div>
    </div>
  );
}
