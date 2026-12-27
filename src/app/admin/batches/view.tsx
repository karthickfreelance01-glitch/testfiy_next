"use client";

import { Calendar, Clock, FileQuestionMark, Layers, Pencil, Plus, Radio, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { StudentPicker } from "@/components/student-picker";
import { useApi } from "@/hooks/use-api";
import { useAdminOptions, type AdminOptions } from "@/hooks/use-options";
import { http } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import { useConfirm, useToast } from "@/components/providers";
import { Async, EmptyState, Field, Input, LoadingBlock, Modal, PageHead, Pill, Select, Spinner, StatusPill } from "@/components/ui";

interface Batch {
  id: number;
  code: string;
  name: string;
  capacity: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
  liveNow: boolean;
  students: number;
  exam: { id: number; title: string; code: string; durationMinutes: number } | null;
  sessionId: number | null;
  scheduledDate: string | null;
  questions: number;
  marks: number;
  exams: { sessionId: number; examId: number; title: string; label: string }[];
}
interface BatchDetail {
  id: number;
  code: string;
  name: string;
  capacity: number;
  startDate: string | null;
  endDate: string | null;
  status: string;
  studentIds: number[];
  students: { id: number; regNo: string; name: string }[];
}

export default function BatchesView() {
  const state = useApi<Batch[]>("/api/admin/batches");
  const options = useAdminOptions();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Batch | "new" | null>(null);

  const remove = async (b: Batch) => {
    const ok = await confirm({ title: "Delete batch?", message: `${b.code} — ${b.name} will be deleted. Its ${b.students} student(s) become unassigned.`, confirmText: "Delete batch", tone: "rose" });
    if (!ok) return;
    try {
      await http.del(`/api/admin/batches/${b.id}`);
      toast.success("Batch deleted", b.name);
      void state.reload();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  };

  return (
    <AppShell panel="admin" title="Batch Management">
      <PageHead
        title="Examination batches"
        sub="Each batch links a group of students to an examination and its question set."
        actions={
          <button type="button" className="btn btn-navy" onClick={() => setEditing("new")}>
            <Plus /> Create batch
          </button>
        }
      />
      <Async state={state}>
        {(batches) =>
          !batches.length ? (
            <div className="card-x">
              <EmptyState icon={Layers} title="No batches yet" message="Create a batch to group students for an examination." />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-6">
              {batches.map((b) => (
                <div key={b.id} className="exam-card card-hover flex flex-col">
                  <div className="flex justify-between items-start mb-4 gap-2">
                    <div className="min-w-0">
                      <Pill tone="navy" className="mb-2">
                        {b.code}
                      </Pill>
                      <h5>{b.name}</h5>
                      <small className="text-ink-3">{b.exam?.title ?? "No examination linked"}</small>
                    </div>
                    {b.liveNow ? <StatusPill status="live" /> : <StatusPill status={b.status} />}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center my-3 text-sm">
                    <div className="bg-bg rounded-xl py-2">
                      <b className="block">
                        {b.students}
                        <span className="text-ink-3 font-normal text-xs">/{b.capacity}</span>
                      </b>
                      Students
                    </div>
                    <div className="bg-bg rounded-xl py-2">
                      <b className="block">{b.questions}</b>Questions
                    </div>
                    <div className="bg-bg rounded-xl py-2">
                      <b className="block">{b.marks}</b>Marks
                    </div>
                  </div>
                  <ul className="meta-list mb-4 flex-1">
                    <li>
                      <Calendar /> {b.startDate ? `${fmtDate(b.startDate)}${b.endDate && b.endDate !== b.startDate ? ` – ${fmtDate(b.endDate)}` : ""}` : b.scheduledDate ? fmtDate(b.scheduledDate) : "Dates not set"}
                    </li>
                    <li>
                      <Clock /> {b.exam ? `${b.exam.durationMinutes} minutes` : "—"}
                    </li>
                    {b.exams.length > 1 && (
                      <li>
                        <Layers /> {b.exams.length} examinations
                      </li>
                    )}
                  </ul>
                  <div className="flex gap-2">
                    <button type="button" className="btn btn-light-navy btn-sm flex-1" onClick={() => setEditing(b)}>
                      <Pencil /> Edit
                    </button>
                    <Link href={`/admin/students?batch=${b.id}`} className="btn btn-ghost btn-sm" title="Students">
                      <Users />
                    </Link>
                    <Link href="/admin/questions" className="btn btn-ghost btn-sm" title="Questions">
                      <FileQuestionMark />
                    </Link>
                    {b.liveNow && b.sessionId && (
                      <Link href={`/admin/live-control?session=${b.sessionId}`} className="btn btn-rose btn-sm" title="Live control">
                        <Radio />
                      </Link>
                    )}
                    <button type="button" className="btn btn-ghost btn-sm text-rose" title="Delete" onClick={() => void remove(b)}>
                      <Trash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        }
      </Async>
      {editing && options.data && (
        <BatchForm
          batch={editing === "new" ? null : editing}
          options={options.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void state.reload();
            void options.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function BatchForm({ batch, options, onClose, onSaved }: { batch: Batch | null; options: AdminOptions; onClose: () => void; onSaved: () => void }) {
  const detail = useApi<BatchDetail>(batch ? `/api/admin/batches/${batch.id}` : null);
  if (batch && !detail.data) return <Modal open onClose={onClose} title="Edit batch">{detail.error ? <p className="text-rose">{detail.error.message}</p> : <LoadingBlock />}</Modal>;
  return <BatchFormInner batch={batch} detail={detail.data ?? null} options={options} onClose={onClose} onSaved={onSaved} />;
}

function BatchFormInner({ batch, detail, options, onClose, onSaved }: { batch: Batch | null; detail: BatchDetail | null; options: AdminOptions; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: detail?.name ?? "",
    code: detail?.code ?? "",
    capacity: String(detail?.capacity ?? 250),
    startDate: detail?.startDate ?? "",
    endDate: detail?.endDate ?? "",
    status: detail?.status ?? "draft",
    examId: batch?.exam?.id ? String(batch.exam.id) : "",
    studentIds: detail?.studentIds ?? [],
  });
  const { errors, saving, submit } = useSubmit();
  const save = async () => {
    const body = { ...f, capacity: Number(f.capacity), startDate: f.startDate || null, endDate: f.endDate || null, examId: f.examId ? Number(f.examId) : null };
    const r = await submit(() => (batch ? http.put(`/api/admin/batches/${batch.id}`, body) : http.post("/api/admin/batches", body)), "Batch saved");
    if (r) onSaved();
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={batch ? `Edit batch ${batch.code}` : "Create batch"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void save()}>
            {saving && <Spinner />} Save batch
          </button>
        </>
      }
    >
      <div className="grid md:grid-cols-12 gap-4">
        <Field label="Batch name" required error={errors.name} className="md:col-span-6">
          <Input value={f.name} maxLength={80} placeholder="Batch 05" invalid={!!errors.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Batch code" required error={errors.code} className="md:col-span-3">
          <Input value={f.code} maxLength={20} placeholder="B05" invalid={!!errors.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Capacity" error={errors.capacity} className="md:col-span-3">
          <Input type="number" min={1} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} />
        </Field>
        <Field label="Examination" error={errors.examId} hint="Linking an examination creates its session for this batch." className="md:col-span-12">
          <Select value={f.examId} onChange={(e) => setF({ ...f, examId: e.target.value })}>
            <option value="">— None —</option>
            {options.exams.map((x) => (
              <option key={x.id} value={x.id}>
                {x.code} — {x.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Start date" error={errors.startDate} className="md:col-span-4">
          <Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} />
        </Field>
        <Field label="End date" error={errors.endDate} className="md:col-span-4">
          <Input type="date" value={f.endDate} invalid={!!errors.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} />
        </Field>
        <Field label="Status" error={errors.status} className="md:col-span-4">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="draft">Draft</option>
            <option value="scheduled">Scheduled</option>
            <option value="live">Live</option>
            <option value="completed">Completed</option>
          </Select>
        </Field>
        <Field label="Assigned students" error={errors.studentIds} hint="Students already in another batch are moved to this one." className="md:col-span-12">
          <StudentPicker value={f.studentIds} onChange={(ids) => setF({ ...f, studentIds: ids })} known={detail?.students ?? []} />
        </Field>
        <p className="md:col-span-12 text-sm text-ink-3">The question set comes from the linked examination (subjects, counts and difficulty mix are set under Examination Management).</p>
      </div>
    </Modal>
  );
}
