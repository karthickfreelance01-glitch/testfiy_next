"use client";

import { Eye, FileSpreadsheet, KeyRound, Layers, MailCheck, Pencil, Plus, Trash2, UserCheck, UserRoundX, Users } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { useAction, useApi, usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { useAdminOptions, type AdminOptions } from "@/hooks/use-options";
import { download, http } from "@/lib/client";
import { fmtDate, fmtDateTime, fmtMobile, inr, num } from "@/lib/format";
import { useAuth, useConfirm, useToast } from "@/components/providers";
import { Async, Avatar, Check, Drawer, EmptyState, Field, Input, LoadingBlock, Menu, Modal, PageHead, Pagination, SearchBox, Select, SortTh, Spinner, StatCard, StatusPill, Textarea, UserCell } from "@/components/ui";

interface Student {
  id: number;
  regNo: string;
  name: string;
  email: string;
  avatarColor: string | null;
  status: string;
  lastLoginAt: string | null;
  dob: string | null;
  gender: string | null;
  category: string | null;
  fatherName: string | null;
  motherName: string | null;
  mobile: string;
  state: string | null;
  city: string | null;
  address: string | null;
  photoUrl: string | null;
  batch: { id: number; code: string; name: string } | null;
  plan: { id: number; code: string; name: string } | null;
  paymentStatus: string;
  registrationStatus: string;
  createdAt: string;
}
interface Detail extends Student {
  history: { exam: string; status: string; score: number | null; maxScore: number | null; rank: number | null }[];
  payments: { id: number; amount: number; status: string; invoiceNo: string | null; date: string }[];
}
type Stats = { total: number; active: number; awaiting: number; unassigned: number };

export default function StudentsView() {
  const params = useSearchParams();
  const list = useListQuery("/api/admin/students", { batchId: params.get("batch") ?? "", payment: params.get("payment") ?? "", category: "", status: "" }, { sort: "date", order: "desc" });
  const state = usePaged<Student, { stats: Stats }>(list.url);
  // A search started from the top bar arrives as ?q=
  useEffect(() => {
    const q = params.get("q");
    if (q !== null) list.setQ(q);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = useAdminOptions();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { run, busy } = useAction();
  const manage = can("students.manage");

  const [selected, setSelected] = useState<number[]>([]);
  const [editing, setEditing] = useState<Student | null | "new">(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [viewId, setViewId] = useState<number | null>(null);

  const rows = state.rows;
  const allChecked = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const toggleAll = () => setSelected(allChecked ? selected.filter((id) => !rows.some((r) => r.id === id)) : [...new Set([...selected, ...rows.map((r) => r.id)])]);
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const action = (s: Student, kind: "resend_activation" | "reset_password") =>
    run(`${kind}-${s.id}`, async () => {
      try {
        await http.post(`/api/admin/students/${s.id}/actions`, { action: kind });
        toast.success(kind === "resend_activation" ? "Activation email sent" : "Password reset link sent", s.email);
      } catch (e) {
        toast.error("Action failed", (e as Error).message);
      }
    });

  const remove = async (s: Student) => {
    const ok = await confirm({
      title: "Delete student?",
      message: `${s.name} (${s.regNo}) will be removed and can no longer sign in. Payment and result records are kept for audit.`,
      confirmText: "Delete student",
      tone: "rose",
    });
    if (!ok) return;
    try {
      await http.del(`/api/admin/students/${s.id}`);
      toast.success("Student deleted", s.name);
      setSelected((x) => x.filter((id) => id !== s.id));
      void state.reload();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  };

  const exportCsv = () =>
    run("export", async () => {
      try {
        await download(`/api/admin/students/export${list.exportQuery}`);
      } catch (e) {
        toast.error("Export failed", (e as Error).message);
      }
    });

  const stats = state.meta?.stats;
  return (
    <AppShell panel="admin" title="Student Management">
      <PageHead
        title="Students"
        sub="Manage every registered student, their batch and their account status."
        actions={
          <>
            <button type="button" className="btn btn-ghost" disabled={busy === "export"} onClick={() => void exportCsv()}>
              {busy === "export" ? <Spinner /> : <FileSpreadsheet />} Export
            </button>
            {manage && (
              <button type="button" className="btn btn-navy" onClick={() => setEditing("new")}>
                <Plus /> Add student
              </button>
            )}
          </>
        }
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Users} tone="navy" label="Total" value={stats ? num(stats.total) : "—"} />
        <StatCard icon={UserCheck} tone="green" label="Active" value={stats ? num(stats.active) : "—"} />
        <StatCard icon={UserRoundX} tone="gold" label="Awaiting payment" value={stats ? num(stats.awaiting) : "—"} />
        <StatCard icon={Layers} tone="violet" label="Unassigned to batch" value={stats ? num(stats.unassigned) : "—"} />
      </div>
      <div className="card-x">
        <div className="card-x-head">
          <div className="toolbar flex-1">
            <SearchBox value={list.q} onChange={list.setQ} placeholder="Search name, reg. no., email, mobile…" className="min-w-[240px]" />
            <Select className="form-select-sm !w-auto" value={String(list.filters.batchId)} onChange={(e) => list.setFilter("batchId", e.target.value)}>
              <option value="">All batches</option>
              <option value="none">Unassigned</option>
              {options.data?.batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} — {b.name}
                </option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.payment)} onChange={(e) => list.setFilter("payment", e.target.value)}>
              <option value="">All payments</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.category)} onChange={(e) => list.setFilter("category", e.target.value)}>
              <option value="">All categories</option>
              {options.data?.categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.status)} onChange={(e) => list.setFilter("status", e.target.value)}>
              <option value="">All accounts</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="inactive">Inactive</option>
              <option value="blocked">Blocked</option>
            </Select>
          </div>
          {manage && (
            <button type="button" className="btn btn-light-navy btn-sm" disabled={!selected.length} onClick={() => setAssignOpen(true)}>
              <Layers /> Assign batch{selected.length ? ` (${selected.length})` : ""}
            </button>
          )}
        </div>
        {state.loading && !rows.length ? (
          <LoadingBlock />
        ) : state.error ? (
          <div className="card-x-body text-rose text-sm">{state.error.message}</div>
        ) : !rows.length ? (
          <EmptyState icon={Users} title="No students found" message="Try a different search or clear the filters." action={<button type="button" className="btn btn-ghost btn-sm" onClick={list.resetFilters}>Clear filters</button>} />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  {manage && (
                    <th style={{ width: 36 }}>
                      <input type="checkbox" className="form-check-input" checked={allChecked} onChange={toggleAll} aria-label="Select all" />
                    </th>
                  )}
                  <SortTh label="Student" field="name" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <SortTh label="Reg. No." field="regNo" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th>Mobile</th>
                  <th>Category</th>
                  <SortTh label="Location" field="city" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th>Batch</th>
                  <th>Payment</th>
                  <th>Account</th>
                  <SortTh label="Registered" field="date" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    {manage && (
                      <td>
                        <input type="checkbox" className="form-check-input" checked={selected.includes(s.id)} onChange={() => toggle(s.id)} aria-label={`Select ${s.name}`} />
                      </td>
                    )}
                    <td>
                      <button type="button" className="text-left" onClick={() => setViewId(s.id)}>
                        <UserCell name={s.name} sub={s.email} src={s.photoUrl} color={s.avatarColor} />
                      </button>
                    </td>
                    <td className="whitespace-nowrap">{s.regNo}</td>
                    <td className="whitespace-nowrap">{fmtMobile(s.mobile)}</td>
                    <td>{s.category ?? "—"}</td>
                    <td>{[s.city, s.state].filter(Boolean).join(", ") || "—"}</td>
                    <td>{s.batch ? s.batch.code : <span className="text-ink-3">—</span>}</td>
                    <td>
                      <StatusPill status={s.paymentStatus} />
                    </td>
                    <td>
                      <StatusPill status={s.status} />
                    </td>
                    <td className="whitespace-nowrap">{fmtDate(s.createdAt)}</td>
                    <td className="text-end">
                      <Menu
                        items={[
                          { label: "View details", icon: Eye, onClick: () => setViewId(s.id) },
                          { label: "Edit", icon: Pencil, onClick: () => setEditing(s), hidden: !manage },
                          { label: "Resend activation email", icon: MailCheck, onClick: () => void action(s, "resend_activation"), hidden: !manage || !!s.lastLoginAt },
                          { label: "Send password reset link", icon: KeyRound, onClick: () => void action(s, "reset_password"), hidden: !manage },
                          { label: "Delete", icon: Trash2, danger: true, onClick: () => void remove(s), hidden: !manage },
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

      {editing && options.data && (
        <StudentForm
          student={editing === "new" ? null : editing}
          options={options.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void state.reload();
          }}
        />
      )}
      {assignOpen && options.data && (
        <AssignModal
          ids={selected}
          options={options.data}
          onClose={() => setAssignOpen(false)}
          onDone={() => {
            setAssignOpen(false);
            setSelected([]);
            void state.reload();
          }}
        />
      )}
      <StudentDrawer id={viewId} onClose={() => setViewId(null)} onEdit={manage ? (s) => { setViewId(null); setEditing(s); } : undefined} />
    </AppShell>
  );
}

function StudentForm({ student, options, onClose, onSaved }: { student: Student | null; options: AdminOptions; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: student?.name ?? "",
    email: student?.email ?? "",
    mobile: student?.mobile ?? "",
    dob: student?.dob ?? "",
    gender: student?.gender ?? "",
    fatherName: student?.fatherName ?? "",
    motherName: student?.motherName ?? "",
    category: student?.category ?? "",
    state: student?.state ?? "Tamil Nadu",
    city: student?.city ?? "",
    address: student?.address ?? "",
    batchId: student?.batch?.id ? String(student.batch.id) : "",
    planId: student?.plan?.id ? String(student.plan.id) : "",
    status: student?.status ?? "active",
  });
  const { errors, saving, submit } = useSubmit();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      ...f,
      dob: f.dob || null,
      gender: f.gender || null,
      category: f.category || null,
      batchId: f.batchId ? Number(f.batchId) : null,
      planId: f.planId ? Number(f.planId) : null,
    };
    const r = await submit(
      () => (student ? http.put(`/api/admin/students/${student.id}`, body) : http.post("/api/admin/students", body)),
      student ? "Student updated" : "Student saved and activation email sent"
    );
    if (r) onSaved();
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={student ? `Edit student — ${student.regNo}` : "Add student"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="student-form" className="btn btn-navy" disabled={saving}>
            {saving && <Spinner />} Save student
          </button>
        </>
      }
    >
      <form id="student-form" onSubmit={onSubmit} noValidate className="grid md:grid-cols-12 gap-4">
        <Field label="Student name" required error={errors.name} className="md:col-span-6">
          <Input value={f.name} onChange={set("name")} invalid={!!errors.name} maxLength={150} />
        </Field>
        <Field label="Email" required error={errors.email} className="md:col-span-6">
          <Input type="email" value={f.email} onChange={set("email")} invalid={!!errors.email} />
        </Field>
        <Field label="Mobile" required error={errors.mobile} className="md:col-span-4">
          <Input inputMode="numeric" maxLength={10} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, "") })} invalid={!!errors.mobile} />
        </Field>
        <Field label="Date of birth" error={errors.dob} className="md:col-span-4">
          <Input type="date" value={f.dob} onChange={set("dob")} invalid={!!errors.dob} />
        </Field>
        <Field label="Gender" error={errors.gender} className="md:col-span-4">
          <Select value={f.gender} onChange={set("gender")}>
            <option value="">—</option>
            {options.genders.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </Select>
        </Field>
        <Field label="Father's name" error={errors.fatherName} className="md:col-span-6">
          <Input value={f.fatherName} onChange={set("fatherName")} maxLength={150} />
        </Field>
        <Field label="Mother's name" error={errors.motherName} className="md:col-span-6">
          <Input value={f.motherName} onChange={set("motherName")} maxLength={150} />
        </Field>
        <Field label="Category" error={errors.category} className="md:col-span-4">
          <Select value={f.category} onChange={set("category")}>
            <option value="">—</option>
            {options.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="State" error={errors.state} className="md:col-span-4">
          <Select value={f.state} onChange={set("state")}>
            <option value="">—</option>
            {options.states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
        <Field label="City" error={errors.city} className="md:col-span-4">
          <Input value={f.city} onChange={set("city")} maxLength={80} />
        </Field>
        <Field label="Address" error={errors.address} className="md:col-span-12">
          <Textarea rows={2} value={f.address} onChange={set("address")} maxLength={500} />
        </Field>
        <Field label="Batch" error={errors.batchId} className="md:col-span-4">
          <Select value={f.batchId} onChange={set("batchId")}>
            <option value="">— Not assigned —</option>
            {options.batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Plan" error={errors.planId} className="md:col-span-4">
          <Select value={f.planId} onChange={set("planId")}>
            <option value="">—</option>
            {options.plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({inr(p.price)})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Account status" error={errors.status} className="md:col-span-4">
          <Select value={f.status} onChange={set("status")}>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="inactive">Inactive</option>
            <option value="blocked">Blocked</option>
          </Select>
        </Field>
        {!student && <p className="md:col-span-12 text-sm text-ink-3">The student receives an email with a link to set their password.</p>}
      </form>
    </Modal>
  );
}

function AssignModal({ ids, options, onClose, onDone }: { ids: number[]; options: AdminOptions; onClose: () => void; onDone: () => void }) {
  const [batchId, setBatchId] = useState(options.batches[0]?.id ? String(options.batches[0].id) : "");
  const [notify, setNotify] = useState(true);
  const { errors, saving, submit } = useSubmit();
  const onSubmit = async () => {
    const r = await submit(() => http.post("/api/admin/students/assign-batch", { studentIds: ids, batchId: Number(batchId), notify }), `${ids.length} student${ids.length === 1 ? "" : "s"} assigned to the batch`);
    if (r) onDone();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Assign students to batch"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-navy" disabled={saving || !batchId} onClick={() => void onSubmit()}>
            {saving && <Spinner />} Assign
          </button>
        </>
      }
    >
      <p className="text-sm text-ink-2 mb-4">
        The {ids.length} selected student{ids.length === 1 ? "" : "s"} will see only this batch&apos;s examinations.
      </p>
      <Field label="Batch" error={errors.batchId ?? errors.studentIds}>
        <Select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
          {options.batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.code} — {b.name}
            </option>
          ))}
        </Select>
      </Field>
      <div className="mt-4">
        <Check checked={notify} onChange={setNotify} label={<span className="text-sm">Tell students by email and on their dashboard</span>} />
      </div>
    </Modal>
  );
}

function StudentDrawer({ id, onClose, onEdit }: { id: number | null; onClose: () => void; onEdit?: (s: Student) => void }) {
  const state = useApi<Detail>(id ? `/api/admin/students/${id}` : null);
  return (
    <Drawer
      open={id !== null}
      onClose={onClose}
      title="Student details"
      footer={
        onEdit && state.data ? (
          <button type="button" className="btn btn-navy" onClick={() => onEdit(state.data!)}>
            <Pencil /> Edit student
          </button>
        ) : undefined
      }
    >
      <Async state={state}>
        {(s) => (
          <div className="grid gap-6">
            <div className="text-center">
              <div className="flex justify-center mb-3">
                <Avatar name={s.name} src={s.photoUrl} color={s.avatarColor} size="xl" />
              </div>
              <h5>{s.name}</h5>
              <div className="text-sm text-ink-3">
                {s.regNo} · {s.email}
              </div>
              <div className="flex justify-center gap-2 mt-3">
                <StatusPill status={s.status} />
                <StatusPill status={s.paymentStatus} />
                <StatusPill status={s.registrationStatus} />
              </div>
            </div>
            <dl className="kv" style={{ gridTemplateColumns: "120px 1fr" }}>
              <dt>Mobile</dt>
              <dd>{fmtMobile(s.mobile)}</dd>
              <dt>Date of birth</dt>
              <dd>{fmtDate(s.dob)}</dd>
              <dt>Gender</dt>
              <dd>{s.gender ?? "—"}</dd>
              <dt>Category</dt>
              <dd>{s.category ?? "—"}</dd>
              <dt>Father</dt>
              <dd>{s.fatherName ?? "—"}</dd>
              <dt>Mother</dt>
              <dd>{s.motherName ?? "—"}</dd>
              <dt>Address</dt>
              <dd>{[s.address, s.city, s.state].filter(Boolean).join(", ") || "—"}</dd>
              <dt>Batch</dt>
              <dd>{s.batch ? `${s.batch.name} (${s.batch.code})` : "Not assigned"}</dd>
              <dt>Plan</dt>
              <dd>{s.plan?.name ?? "—"}</dd>
              <dt>Registered</dt>
              <dd>{fmtDateTime(s.createdAt)}</dd>
              <dt>Last login</dt>
              <dd>{s.lastLoginAt ? fmtDateTime(s.lastLoginAt) : "Never"}</dd>
            </dl>
            <div>
              <h6 className="mb-2">Examination history</h6>
              {s.history.length ? (
                <ul className="grid gap-2 text-sm">
                  {s.history.map((h, i) => (
                    <li key={i} className="flex justify-between gap-3 bg-bg rounded-lg px-3 py-2">
                      <span>
                        <b>{h.exam}</b>
                        <span className="block text-ink-3">{h.status === "in_progress" ? "In progress" : h.status === "auto_submitted" ? "Auto-submitted" : "Submitted"}</span>
                      </span>
                      <span className="text-right">
                        {h.score !== null ? (
                          <>
                            <b>
                              {h.score}/{h.maxScore}
                            </b>
                            {h.rank ? <span className="block text-ink-3">Rank {h.rank}</span> : null}
                          </>
                        ) : (
                          <span className="text-ink-3">Result pending</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-3">No examinations attempted yet.</p>
              )}
            </div>
            <div>
              <h6 className="mb-2">Payments</h6>
              {s.payments.length ? (
                <ul className="grid gap-2 text-sm">
                  {s.payments.map((p) => (
                    <li key={p.id} className="flex justify-between gap-3 bg-bg rounded-lg px-3 py-2">
                      <span>
                        <b>{inr(p.amount)}</b>
                        <span className="block text-ink-3">
                          {fmtDateTime(p.date)}
                          {p.invoiceNo ? ` · ${p.invoiceNo}` : ""}
                        </span>
                      </span>
                      <StatusPill status={p.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-3">No payments yet.</p>
              )}
            </div>
          </div>
        )}
      </Async>
    </Drawer>
  );
}
