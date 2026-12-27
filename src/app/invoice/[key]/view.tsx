"use client";

import { ArrowLeft, CircleCheck, Download, Printer, Undo2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useApi } from "@/hooks/use-api";
import { fmtDateTime, inr } from "@/lib/format";
import { useAuth } from "@/components/providers";
import { Async, Brand, Pill } from "@/components/ui";

interface Invoice {
  invoiceNo: string;
  orderId: string;
  paymentId: string | null;
  description: string | null;
  amount: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  methodLabel: string | null;
  mode: string;
  status: string;
  paidAt: string | null;
  refundAmount: number | null;
  refundedAt: string | null;
  plan: { name: string } | null;
  institution: { name: string; shortName: string; tagline: string; address: string; gstin: string; sacCode: string; email: string; phone: string; logoPath: string | null };
  billTo: { name: string; regNo: string; email: string; mobile: string; address: string; batch: string | null };
  issuedOn: string;
  amountInWords: string;
}

export default function InvoiceView() {
  const { key } = useParams<{ key: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const state = useApi<Invoice>(`/api/invoices/${encodeURIComponent(decodeURIComponent(key))}`);
  const back = user?.role === "student" ? "/student/payments" : "/admin/payments";
  return (
    <div className="min-h-screen bg-bg">
      <div className="sc-actions no-print">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => (window.history.length > 1 ? router.back() : router.push(back))}>
          <ArrowLeft /> Back to payments
        </button>
        <div className="flex gap-2">
          <button type="button" className="btn btn-light-navy btn-sm" onClick={() => window.print()}>
            <Printer /> Print
          </button>
          <button type="button" className="btn btn-navy btn-sm" onClick={() => window.print()} title="Choose 'Save as PDF' in the print dialog">
            <Download /> Download PDF
          </button>
        </div>
      </div>
      <div className="px-4">
        <Async state={state}>
          {(inv) => {
            const i = inv.institution;
            return (
              <div className="invoice">
                <div className="flex justify-between flex-wrap gap-4 pb-6 border-b border-line">
                  <div>
                    <div className="mb-2">
                      <Brand name={i.name} sub={i.tagline || "Learn. Practice. Achieve."} logoUrl={i.logoPath ? `/api/files/${i.logoPath}` : null} />
                    </div>
                    <div className="text-sm text-ink-2">
                      {i.address}
                      <br />
                      {i.gstin ? `GSTIN: ${i.gstin} · ` : ""}
                      {i.email}
                    </div>
                  </div>
                  <div className="text-right">
                    <h3 className="font-extrabold text-2xl text-navy-800 mb-1">TAX INVOICE</h3>
                    <div className="text-sm text-ink-2">
                      Invoice No. <b className="text-ink">{inv.invoiceNo}</b>
                      <br />
                      Date: {inv.issuedOn}
                    </div>
                    {inv.status === "refunded" ? (
                      <Pill tone="violet" className="mt-2">
                        <Undo2 /> REFUNDED
                      </Pill>
                    ) : (
                      <Pill tone="green" className="mt-2">
                        <CircleCheck /> PAID
                      </Pill>
                    )}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 py-6 gap-6">
                  <div>
                    <div className="ls-up text-ink-3 mb-2">Billed to</div>
                    <b>{inv.billTo.name}</b>
                    <div className="text-sm text-ink-2">
                      Reg. No. {inv.billTo.regNo}
                      <br />
                      {inv.billTo.address}
                      <br />
                      {inv.billTo.email} · +91 {inv.billTo.mobile}
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <div className="ls-up text-ink-3 mb-2">Payment details</div>
                    <div className="text-sm text-ink-2">
                      Method: {inv.methodLabel ?? "Online"} ({inv.mode === "razorpay" ? "Razorpay" : "Online"})
                      <br />
                      Transaction ID: <b className="text-ink">{inv.paymentId ?? "—"}</b>
                      <br />
                      Order ID: {inv.orderId}
                      <br />
                      Paid on: {fmtDateTime(inv.paidAt)}
                    </div>
                  </div>
                </div>
                <div className="table-wrap border border-line rounded-lg">
                  <table className="table-x">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Description</th>
                        <th>SAC</th>
                        <th className="!text-right">Qty</th>
                        <th className="!text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>1</td>
                        <td className="t-strong">
                          {inv.plan?.name ?? inv.description ?? "Examination fee"}
                          <div className="text-sm text-ink-3 font-normal">
                            {inv.billTo.batch ? `${inv.billTo.batch} · ` : ""}Online live examination
                          </div>
                        </td>
                        <td>{i.sacCode || "999293"}</td>
                        <td className="text-end">1</td>
                        <td className="text-end">{inr(inv.taxableAmount, 2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex justify-end mt-4">
                  <div className="w-full sm:w-1/2">
                    <Line label="Taxable value" value={inr(inv.taxableAmount, 2)} />
                    <Line label="CGST @ 9%" value={inr(inv.cgst, 2)} />
                    <Line label="SGST @ 9%" value={inr(inv.sgst, 2)} />
                    <div className="flex justify-between py-2 border-t border-line mt-2">
                      <b>Total paid</b>
                      <b className="text-lg text-navy-800">{inr(inv.amount, 2)}</b>
                    </div>
                    {inv.refundAmount ? <Line label={`Refunded on ${fmtDateTime(inv.refundedAt)}`} value={`− ${inr(inv.refundAmount, 2)}`} /> : null}
                    <div className="text-sm text-ink-3 text-right">{inv.amountInWords}</div>
                  </div>
                </div>
                <div className="border-t border-line mt-6 pt-3 text-sm text-ink-3 flex justify-between flex-wrap gap-2">
                  <span>This is a computer-generated invoice and needs no signature.</span>
                  <span>Thank you for registering!</span>
                </div>
              </div>
            );
          }}
        </Async>
      </div>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm py-1">
      <span className="text-ink-2">{label}</span>
      <span>{value}</span>
    </div>
  );
}
