"use client";

import { Bell, Check, Eye, Mail, X } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useAction, useApi, useDebounced } from "@/hooks/use-api";
import { http, qs } from "@/lib/client";
import { fmtDate, fmtDateTime, fmtMobile } from "@/lib/format";
import { useConfirm, useToast } from "@/components/providers";
import { Async, Avatar, Drawer, EmptyState, PageHead, Pill, SearchBox, Spinner, StatusPill, Tabs } from "@/components/ui";

interface Reg {
  id: number;
  regNo: string;
  name: string;
  email: string;
  avatarColor: string | null;
  photoUrl: string | null;
  mobile: string;
  category: string | null;
  city: string | null;
  state: string | null;
  dob: string | null;
  gender: string | null;
  fatherName: string | null;
  motherName: string | null;
  address: string | null;
  paymentStatus: string;
  registrationStatus: string;
  approvedAt: string | null;
  batch: { name: string } | null;
  plan: { name: string } | null;
  createdAt: string;
}
type Filter = "" | "pending" | "paid" | "failed" | "refunded";

export default function RegistrationsView() {
  const [filter, setFilter] = useState<Filter>("");
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const state = useApi<{ rows: Reg[]; counts: { all: number; pending: number; paid: number; failed: number } }>(`/api/admin/registrations${qs({ filter, q: dq })}`);
  const toast = useToast();
  const confirm = useConfirm();
  const { run, busy } = useAction();
  const [view, setView] = useState<Reg | null>(null);

  const act = async (r: Reg, action: "approve" | "reject" | "remind") => {
    if (action === "reject") {
      const ok = await confirm({ title: "Reject registration?", message: `${r.name} (${r.regNo}) will be told that the registration was rejected.`, confirmText: "Reject", tone: "rose" });
      if (!ok) return;
    }
    await run(`${action}-${r.id}`, async () => {
      try {
        const updated = await http.post<Reg>(`/api/admin/registrations/${r.id}`, { action });
        toast.success(action === "approve" ? "Registration approved" : action === "reject" ? "Registration rejected" : "Payment reminder sent", r.name);
        state.setData((d) => (d ? { ...d, rows: d.rows.map((x) => (x.id === r.id ? { ...x, ...updated } : x)) } : d));
        if (view?.id === r.id) setView({ ...r, ...updated });
      } catch (e) {
        toast.error("Action failed", (e as Error).message);
      }
    });
  };

  const remindAll = async () => {
    const n = state.data?.counts.pending ?? 0;
    const ok = await confirm({ title: "Remind pending registrations?", message: `Reminder emails will be sent to ${n} student${n === 1 ? "" : "s"} who have not paid yet.`, confirmText: "Send reminders" });
    if (!ok) return;
    await run("remind-all", async () => {
      try {
        const r = await http.post<{ sent: number }>("/api/admin/registrations/remind");
        toast.info("Reminders queued", `Reminder emails queued for ${r.sent} pending registration${r.sent === 1 ? "" : "s"}.`);
      } catch (e) {
        toast.error("Could not send reminders", (e as Error).message);
      }
    });
  };

  const c = state.data?.counts;
  return (
    <AppShell panel="admin" title="Registration Management">
      <PageHead
        title="Registrations"
        sub="Check new registrations, approve confirmed ones and follow up incomplete applications."
        actions={
          <button type="button" className="btn btn-ghost" disabled={busy === "remind-all" || !c?.pending} onClick={() => void remindAll()}>
            {busy === "remind-all" ? <Spinner /> : <Mail />} Remind pending
          </button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <Tabs
          value={filter}
          onChange={setFilter}
          tabs={[
            { key: "", label: "All", count: c?.all },
            { key: "pending", label: "Awaiting payment", count: c?.pending },
            { key: "paid", label: "Confirmed", count: c?.paid },
            { key: "failed", label: "Payment failed", count: c?.failed },
            { key: "refunded", label: "Refunded" },
          ]}
        />
        <SearchBox value={q} onChange={setQ} placeholder="Search name, reg. no., email…" className="min-w-[240px]" />
      </div>
      <Async state={state}>
        {(d) =>
          !d.rows.length ? (
            <div className="card-x">
              <EmptyState title="No registrations" message="Nothing matches this filter." />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
              {d.rows.map((r) => (
                <div key={r.id} className="card-x card-hover h-full">
                  <div className="card-x-body">
                    <div className="flex gap-3 items-center mb-4">
                      <Avatar name={r.name} src={r.photoUrl} color={r.avatarColor} size="lg" />
                      <div className="flex-1 min-w-0">
                        <b className="block truncate">{r.name}</b>
                        <div className="text-sm text-ink-3">
                          {r.regNo} · {fmtDate(r.createdAt)}
                        </div>
                      </div>
                      <StatusPill status={r.paymentStatus} />
                    </div>
                    <dl className="kv text-sm mb-4" style={{ gridTemplateColumns: "90px 1fr" }}>
                      <dt>Email</dt>
                      <dd className="truncate">{r.email}</dd>
                      <dt>Mobile</dt>
                      <dd>{fmtMobile(r.mobile)}</dd>
                      <dt>Category</dt>
                      <dd>{r.category ?? "—"}</dd>
                      <dt>Location</dt>
                      <dd>{[r.city, r.state].filter(Boolean).join(", ") || "—"}</dd>
                      <dt>Status</dt>
                      <dd>
                        {r.registrationStatus === "approved" ? (
                          <Pill tone="green">Approved</Pill>
                        ) : r.registrationStatus === "rejected" ? (
                          <Pill tone="rose">Rejected</Pill>
                        ) : (
                          <Pill tone="gray">Submitted</Pill>
                        )}
                      </dd>
                    </dl>
                    <div className="flex gap-2">
                      {r.paymentStatus === "paid" ? (
                        <button type="button" className="btn btn-light-navy btn-sm flex-1" disabled={r.registrationStatus === "approved" || !!busy} onClick={() => void act(r, "approve")}>
                          {busy === `approve-${r.id}` ? <Spinner /> : <Check />} {r.registrationStatus === "approved" ? "Approved" : "Approve"}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-gold btn-sm flex-1" disabled={r.registrationStatus === "rejected" || r.paymentStatus === "refunded" || !!busy} onClick={() => void act(r, "remind")}>
                          {busy === `remind-${r.id}` ? <Spinner /> : <Bell />} Send reminder
                        </button>
                      )}
                      <button type="button" className="btn btn-ghost btn-sm" title="View registration" onClick={() => setView(r)}>
                        <Eye />
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm text-rose" title="Reject" disabled={r.registrationStatus === "rejected" || !!busy} onClick={() => void act(r, "reject")}>
                        <X />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </Async>
      <Drawer open={!!view} onClose={() => setView(null)} title="Registration form">
        {view && (
          <div className="grid gap-5">
            <div className="flex gap-4 items-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {view.photoUrl ? <img src={view.photoUrl} alt="" className="w-24 h-28 object-cover rounded-xl border border-line" /> : <Avatar name={view.name} color={view.avatarColor} size="xl" />}
              <div>
                <h5>{view.name}</h5>
                <div className="text-sm text-ink-3">{view.regNo}</div>
                <div className="flex gap-2 mt-2">
                  <StatusPill status={view.paymentStatus} />
                  <StatusPill status={view.registrationStatus} label={view.registrationStatus === "submitted" ? "Submitted" : undefined} />
                </div>
              </div>
            </div>
            <dl className="kv" style={{ gridTemplateColumns: "120px 1fr" }}>
              <dt>Email</dt>
              <dd>{view.email}</dd>
              <dt>Mobile</dt>
              <dd>{fmtMobile(view.mobile)}</dd>
              <dt>Date of birth</dt>
              <dd>{fmtDate(view.dob)}</dd>
              <dt>Gender</dt>
              <dd>{view.gender ?? "—"}</dd>
              <dt>Category</dt>
              <dd>{view.category ?? "—"}</dd>
              <dt>Father</dt>
              <dd>{view.fatherName ?? "—"}</dd>
              <dt>Mother</dt>
              <dd>{view.motherName ?? "—"}</dd>
              <dt>Address</dt>
              <dd>{[view.address, view.city, view.state].filter(Boolean).join(", ") || "—"}</dd>
              <dt>Plan</dt>
              <dd>{view.plan?.name ?? "—"}</dd>
              <dt>Batch</dt>
              <dd>{view.batch?.name ?? "Not assigned"}</dd>
              <dt>Registered</dt>
              <dd>{fmtDateTime(view.createdAt)}</dd>
              {view.approvedAt && (
                <>
                  <dt>Approved</dt>
                  <dd>{fmtDateTime(view.approvedAt)}</dd>
                </>
              )}
            </dl>
          </div>
        )}
      </Drawer>
    </AppShell>
  );
}
