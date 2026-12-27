"use client";

import { Download, Receipt, RotateCcw, Wallet } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useApi } from "@/hooks/use-api";
import { fmtDateTime, inr } from "@/lib/format";
import { Async, Card, EmptyState, StatCard, StatusPill } from "@/components/ui";

interface Payment {
  id: number;
  orderId: string;
  paymentId: string | null;
  invoiceNo: string | null;
  description: string | null;
  amount: number;
  methodLabel: string | null;
  status: string;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  refundAmount: number | null;
  plan: { name: string } | null;
}

const LABEL: Record<string, string> = { captured: "Paid", failed: "Failed", refunded: "Refunded", created: "Created" };

export default function StudentPayments() {
  const state = useApi<Payment[]>("/api/student/payments");
  return (
    <AppShell panel="student" title="Payment History">
      <Async state={state}>
        {(rows) => {
          const paid = rows.filter((r) => r.status === "captured" || r.status === "refunded");
          const total = paid.reduce((s, r) => s + r.amount - (r.refundAmount ?? 0), 0);
          const refunds = rows.filter((r) => r.status === "refunded").length;
          return (
            <>
              <div className="grid md:grid-cols-3 gap-4 mb-6">
                <StatCard icon={Wallet} tone="green" label="Total paid" value={inr(total)} />
                <StatCard icon={Receipt} tone="navy" label="Invoices" value={rows.filter((r) => r.invoiceNo).length} />
                <StatCard icon={RotateCcw} tone="gold" label="Refunds" value={refunds} />
              </div>
              <Card title="Transactions" noBody>
                {rows.length === 0 ? (
                  <EmptyState
                    icon={Receipt}
                    title="No transactions yet"
                    message="Your payments will be listed here."
                    action={
                      <Link href="/payment" className="btn btn-navy btn-sm">
                        Pay registration fee
                      </Link>
                    }
                  />
                ) : (
                  <div className="table-wrap">
                    <table className="table-x">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Description</th>
                          <th>Transaction ID</th>
                          <th>Method</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th className="!text-right">Invoice</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td className="whitespace-nowrap">{fmtDateTime(r.paidAt ?? r.createdAt)}</td>
                            <td className="t-strong">{r.plan?.name ?? r.description ?? "Examination fee"}</td>
                            <td>
                              <code>{r.paymentId ?? r.orderId}</code>
                            </td>
                            <td>{r.methodLabel ?? "—"}</td>
                            <td className={r.status === "captured" ? "t-strong" : ""}>{inr(r.amount, 2)}</td>
                            <td>
                              <StatusPill status={r.status} label={LABEL[r.status] ?? r.status} />
                              {r.refundAmount ? <div className="text-xs text-ink-3 mt-1">Refunded {inr(r.refundAmount, 2)}</div> : null}
                            </td>
                            <td className="text-end">
                              {r.invoiceNo ? (
                                <Link href={`/invoice/${encodeURIComponent(r.invoiceNo)}`} className="btn btn-light-navy btn-sm">
                                  <Download /> {r.invoiceNo}
                                </Link>
                              ) : (
                                <span className="text-ink-3 text-sm" title={r.failureReason ?? undefined}>
                                  Not charged
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          );
        }}
      </Async>
    </AppShell>
  );
}
