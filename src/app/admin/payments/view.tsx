"use client";

import { CircleCheck, CircleX, Download, FileText, IndianRupee, Mail, RefreshCw, RotateCcw, ShieldCheck, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { useAction, usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { download, http } from "@/lib/client";
import { fmtDateTime, inr, num } from "@/lib/format";
import { useAuth, useToast } from "@/components/providers";
import { Check, EmptyState, Field, Input, LoadingBlock, Menu, Modal, PageHead, Pagination, SearchBox, Select, Spinner, StatCard, StatusPill, UserCell } from "@/components/ui";

interface Payment {
  id: number;
  orderId: string;
  paymentId: string | null;
  invoiceNo: string | null;
  amount: number;
  methodLabel: string | null;
  status: string;
  mode: string;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  refundAmount: number | null;
  student: { id: number; regNo: string; name: string; email: string; avatarColor: string | null } | null;
}
type Summary = { collected: number; today: number; paidCount: number; failed: number; refunds: number };
const LABEL: Record<string, string> = { captured: "Captured", created: "Created", failed: "Failed", refunded: "Refunded" };
const REASONS = ["Student request (within policy)", "Duplicate payment", "Examination cancelled"] as const;

export default function PaymentsView() {
  const list = useListQuery("/api/admin/payments", { status: "", method: "", from: "", to: "" });
  const state = usePaged<Payment, { summary: Summary }>(list.url);
  const { can } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const { run, busy } = useAction();
  const [refund, setRefund] = useState<Payment | null>(null);
  const manage = can("payments.manage");
  const s = state.meta?.summary;

  const post = (p: Payment, action: "reverify" | "resend_receipt") =>
    run(`${action}-${p.id}`, async () => {
      try {
        if (action === "reverify") {
          const r = await http.post<{ status: string; signatureVerified: boolean; gatewayStatus: string | null }>(`/api/admin/payments/${p.id}`, { action });
          toast.info("Payment re-verified", `Status: ${LABEL[r.status] ?? r.status}${r.gatewayStatus ? ` · gateway: ${r.gatewayStatus}` : ""}${r.signatureVerified ? " · signature verified" : ""}`);
          void state.reload();
        } else {
          await http.post(`/api/admin/payments/${p.id}`, { action });
          toast.success("Receipt sent", p.student?.email ?? "");
        }
      } catch (e) {
        toast.error("Action failed", (e as Error).message);
      }
    });

  return (
    <AppShell panel="admin" title="Payment Management">
      <PageHead
        title="Payments"
        sub="Online transactions, checked on the server by signature and webhook."
        actions={
          <>
            <button type="button" className="btn btn-ghost" disabled={busy === "export"} onClick={() => void run("export", () => download(`/api/admin/payments/export${list.exportQuery}`).catch((e) => toast.error("Export failed", e.message)))}>
              {busy === "export" ? <Spinner /> : <Download />} Export
            </button>
            <button type="button" className="btn btn-light-navy" onClick={() => void state.reload()}>
              <RefreshCw /> Refresh
            </button>
          </>
        }
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={IndianRupee} tone="teal" label="Collected" value={s ? inr(s.collected) : "—"} delta={s ? `${inr(s.today)} today` : undefined} deltaTone="muted" />
        <StatCard icon={CircleCheck} tone="green" label="Successful" value={s ? num(s.paidCount) : "—"} />
        <StatCard icon={CircleX} tone="rose" label="Failed" value={s ? num(s.failed) : "—"} />
        <StatCard icon={RotateCcw} tone="violet" label="Refunded" value={s ? inr(s.refunds) : "—"} />
      </div>
      <div className="card-x">
        <div className="card-x-head">
          <div className="toolbar flex-1">
            <SearchBox value={list.q} onChange={list.setQ} placeholder="Search student, txn ID, order, invoice…" className="min-w-[240px]" />
            <Select className="form-select-sm !w-auto" value={String(list.filters.status)} onChange={(e) => list.setFilter("status", e.target.value)}>
              <option value="">All statuses</option>
              <option value="captured">Captured</option>
              <option value="created">Created</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.method)} onChange={(e) => list.setFilter("method", e.target.value)}>
              <option value="">All methods</option>
              <option value="upi">UPI</option>
              <option value="card">Card</option>
              <option value="netbanking">Net banking</option>
              <option value="wallet">Wallet</option>
            </Select>
            <Input type="date" className="form-control-sm !w-auto" value={String(list.filters.from)} onChange={(e) => list.setFilter("from", e.target.value)} aria-label="From date" />
            <span className="text-ink-3 text-sm">to</span>
            <Input type="date" className="form-control-sm !w-auto" value={String(list.filters.to)} onChange={(e) => list.setFilter("to", e.target.value)} aria-label="To date" />
          </div>
        </div>
        {state.loading && !state.rows.length ? (
          <LoadingBlock />
        ) : state.error ? (
          <div className="card-x-body text-rose text-sm">{state.error.message}</div>
        ) : !state.rows.length ? (
          <EmptyState icon={IndianRupee} title="No transactions" message="Nothing matches these filters." />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Transaction ID</th>
                  <th>Order ID</th>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.rows.map((p) => (
                  <tr key={p.id}>
                    <td>{p.student ? <UserCell name={p.student.name} sub={p.student.regNo} color={p.student.avatarColor} /> : "—"}</td>
                    <td>
                      <code>{p.paymentId ?? "—"}</code>
                    </td>
                    <td>
                      <code className="text-ink-3">{p.orderId}</code>
                    </td>
                    <td>{p.invoiceNo ?? "—"}</td>
                    <td className="t-strong whitespace-nowrap">
                      {inr(p.amount, 2)}
                      {p.refundAmount ? <div className="text-xs text-violet font-normal">− {inr(p.refundAmount, 2)}</div> : null}
                    </td>
                    <td>{p.methodLabel ?? "—"}</td>
                    <td className="whitespace-nowrap">{fmtDateTime(p.paidAt ?? p.createdAt)}</td>
                    <td>
                      <span title={p.failureReason ?? undefined}>
                        <StatusPill status={p.status} label={LABEL[p.status]} />
                      </span>
                    </td>
                    <td className="text-end">
                      <Menu
                        items={[
                          { label: "View invoice", icon: FileText, onClick: () => router.push(`/invoice/${encodeURIComponent(p.invoiceNo ?? String(p.id))}`), hidden: !p.invoiceNo },
                          { label: "Re-verify with gateway", icon: ShieldCheck, onClick: () => void post(p, "reverify"), hidden: !manage },
                          { label: "Resend receipt", icon: Mail, onClick: () => void post(p, "resend_receipt"), hidden: !manage || p.status !== "captured" },
                          { label: "Issue refund", icon: Undo2, danger: true, onClick: () => setRefund(p), hidden: !manage || p.status !== "captured" },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {state.meta && state.meta.total > 0 && (
          <div className="card-x-body border-t border-line !py-3">
            <Pagination page={state.meta.page} totalPages={state.meta.totalPages} total={state.meta.total} pageSize={state.meta.pageSize} onPage={list.setPage} />
          </div>
        )}
      </div>
      {refund && (
        <RefundModal
          payment={refund}
          onClose={() => setRefund(null)}
          onDone={() => {
            setRefund(null);
            void state.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function RefundModal({ payment, onClose, onDone }: { payment: Payment; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(String(payment.amount));
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [revokeAccess, setRevoke] = useState(true);
  const { errors, saving, submit } = useSubmit();
  const go = async () => {
    const r = await submit(
      () => http.post(`/api/admin/payments/${payment.id}`, { action: "refund", amount: Number(amount), reason, revokeAccess }),
      payment.mode === "razorpay" ? "Refund started with Razorpay. The status updates when the webhook arrives." : "Refund recorded"
    );
    if (r) onDone();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Issue refund"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-rose" disabled={saving} onClick={() => void go()}>
            {saving && <Spinner />} Issue refund
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2 mb-4">
        {payment.student?.name} · {payment.invoiceNo} · paid {inr(payment.amount, 2)}
      </p>
      <Field label="Refund amount" error={errors.amount} className="mb-4">
        <div className="input-group">
          <span className="input-group-text">₹</span>
          <Input type="number" min={1} max={payment.amount} step="0.01" value={amount} invalid={!!errors.amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </Field>
      <Field label="Reason" error={errors.reason} className="mb-4">
        <Select value={reason} onChange={(e) => setReason(e.target.value)}>
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      </Field>
      <Check checked={revokeAccess} onChange={setRevoke} label={<span className="text-sm">Revoke examination access after the refund</span>} />
    </Modal>
  );
}
