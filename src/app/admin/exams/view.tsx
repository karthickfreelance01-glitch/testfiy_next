"use client";

import { BookOpen, ClipboardList, Copy, ListChecks, Pencil, Plus, RadioTower, Trash2, X, CalendarPlus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { useApi } from "@/hooks/use-api";
import { useAdminOptions, type AdminOptions } from "@/hooks/use-options";
import { http, qs } from "@/lib/client";
import { fmtClock, fmtDate } from "@/lib/format";
import { isCoreSubject } from "@/lib/subjects";
import { useAuth, useConfirm, useToast } from "@/components/providers";
import { Async, EmptyState, Field, Input, LoadingBlock, Menu, Modal, PageHead, SearchBox, Select, Spinner, StatusPill, Switch, Textarea } from "@/components/ui";

interface Session {
  id: number;
  batchId: number;
  batch: { id: number; code: string; name: string } | null;
  scheduledDate: string | null;
  startTime: string | null;
  endTime: string | null;
  registrationOpen: boolean;
  status: string;
  resultStatus: string;
  label: string;
}
interface ExamSubject {
  subjectId: number;
  subject: { id: number; code: string; name: string } | null;
  questionCount: number;
  easyPct: number;
  mediumPct: number;
  hardPct: number;
  selectionMode: "random" | "manual";
}
interface Exam {
  id: number;
  code: string;
  title: string;
  syllabus: string | null;
  instructions: string | null;
  durationMinutes: number;
  positiveMarks: number;
  negativeMarks: number;
  allowResume: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showExplanations: boolean;
  totalQuestions: number;
  totalMarks: number;
  subjects: ExamSubject[];
  sessions: Session[];
}
interface ExamDetail extends Exam {
  paperSize: number;
  manualQuestionIds: number[];
}

const DEFAULT_INSTRUCTIONS =
  "Read all instructions carefully. The examination becomes available only when the administrator starts it. +4 for each correct answer and −1 for each incorrect answer.";

export default function ExamsView() {
  const state = useApi<Exam[]>("/api/admin/exams");
  const options = useAdminOptions();
  const params = useSearchParams();
  const router = useRouter();
  const { can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Exam | "new" | null>(() => (params.get("new") === "1" ? "new" : null));
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (state.data ?? []).filter((e) => !s || e.title.toLowerCase().includes(s) || e.code.toLowerCase().includes(s) || e.sessions.some((x) => x.batch?.code.toLowerCase().includes(s)));
  }, [state.data, q]);

  const duplicate = async (e: Exam) => {
    try {
      const copy = await http.post<Exam>(`/api/admin/exams/${e.id}`);
      toast.success("Examination duplicated", `${copy.code} was created as a draft.`);
      void state.reload();
    } catch (err) {
      toast.error("Could not duplicate", (err as Error).message);
    }
  };
  const remove = async (e: Exam) => {
    const ok = await confirm({ title: "Delete examination?", message: `${e.code} — ${e.title} and its draft sessions will be deleted. Examinations that have started cannot be deleted.`, confirmText: "Delete", tone: "rose" });
    if (!ok) return;
    try {
      await http.del(`/api/admin/exams/${e.id}`);
      toast.success("Examination deleted", e.title);
      void state.reload();
    } catch (err) {
      toast.error("Could not delete", (err as Error).message);
    }
  };

  return (
    <AppShell panel="admin" title="Examination Management">
      <PageHead
        title="Examinations"
        sub="Set up examinations, marking schemes, schedules and question selection."
        actions={
          <button type="button" className="btn btn-navy" onClick={() => setEditing("new")} disabled={!options.data}>
            <Plus /> Create examination
          </button>
        }
      />
      <div className="card-x">
        <div className="card-x-head">
          <SearchBox value={q} onChange={setQ} placeholder="Search title, code or batch…" className="min-w-[260px]" />
        </div>
        <Async state={state}>
          {() =>
            !rows.length ? (
              <EmptyState icon={BookOpen} title="No examinations" message="Create an examination to schedule it for a batch." />
            ) : (
              <div className="table-wrap">
                <table className="table-x">
                  <thead>
                    <tr>
                      <th>Examination</th>
                      <th>Batch</th>
                      <th>Schedule</th>
                      <th>Questions</th>
                      <th>Marking</th>
                      <th>Status</th>
                      <th className="!text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((e) => {
                      const main = e.sessions.find((s) => ["live", "stopped"].includes(s.status)) ?? e.sessions[0];
                      return (
                        <tr key={e.id}>
                          <td>
                            <b className="block text-ink">{e.title}</b>
                            <small className="text-ink-3">
                              {e.code} · {e.durationMinutes} min
                            </small>
                          </td>
                          <td>{e.sessions.map((s) => s.batch?.code).filter(Boolean).join(", ") || "—"}</td>
                          <td className="whitespace-nowrap">
                            {main?.scheduledDate ? (
                              <>
                                {fmtDate(main.scheduledDate)}
                                <small className="block text-ink-3">
                                  {fmtClock(main.startTime)} – {fmtClock(main.endTime)}
                                </small>
                              </>
                            ) : (
                              <span className="text-ink-3">Not scheduled</span>
                            )}
                          </td>
                          <td>
                            {e.totalQuestions} · {e.totalMarks} marks
                          </td>
                          <td className="whitespace-nowrap">
                            +{e.positiveMarks} / −{e.negativeMarks}
                          </td>
                          <td>
                            <StatusPill status={main?.status ?? "draft"} label={main?.label} />
                            {e.sessions.length > 1 && <small className="block text-ink-3 mt-1">{e.sessions.length} batches</small>}
                          </td>
                          <td className="text-end whitespace-nowrap">
                            {main && can("exams.control") && (
                              <button type="button" className="btn btn-ghost btn-sm" title="Live control" onClick={() => router.push(`/admin/live-control${qs({ session: main.id })}`)}>
                                <RadioTower />
                              </button>
                            )}
                            {main && can("results.manage") && (
                              <button type="button" className="btn btn-ghost btn-sm" title="Results" onClick={() => router.push(`/admin/results${qs({ session: main.id })}`)}>
                                <ClipboardList />
                              </button>
                            )}
                            <Menu
                              items={[
                                { label: "Edit", icon: Pencil, onClick: () => setEditing(e) },
                                { label: "Select questions", icon: ListChecks, onClick: () => router.push(`/admin/exams/questions?id=${e.id}`) },
                                { label: "Schedule", icon: CalendarPlus, onClick: () => router.push(`/admin/exams/schedule?id=${e.id}`) },
                                { label: "Duplicate", icon: Copy, onClick: () => void duplicate(e) },
                                { label: "Delete", icon: Trash2, danger: true, onClick: () => void remove(e) },
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          }
        </Async>
      </div>
      {editing && options.data && (
        <ExamForm
          exam={editing === "new" ? null : editing}
          options={options.data}
          onClose={() => {
            setEditing(null);
            if (params.get("new")) router.replace("/admin/exams");
          }}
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

function ExamForm({ exam, options, onClose, onSaved }: { exam: Exam | null; options: AdminOptions; onClose: () => void; onSaved: () => void }) {
  const detail = useApi<ExamDetail>(exam ? `/api/admin/exams/${exam.id}` : null);
  if (exam && !detail.data)
    return (
      <Modal open onClose={onClose} title="Edit examination" size="xl">
        {detail.error ? <p className="text-rose">{detail.error.message}</p> : <LoadingBlock />}
      </Modal>
    );
  return <ExamFormInner exam={detail.data ?? null} options={options} onClose={onClose} onSaved={onSaved} />;
}

type SubjectRow = { subjectId: number; name: string; include: boolean; questionCount: string; easyPct: string; mediumPct: string; hardPct: string; selectionMode: "random" | "manual" };
type SessionRow = { id?: number; batchId: string; scheduledDate: string; startTime: string; endTime: string; registrationOpen: boolean; status?: string };

function ExamFormInner({ exam, options, onClose, onSaved }: { exam: ExamDetail | null; options: AdminOptions; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    title: exam?.title ?? "",
    code: exam?.code ?? "",
    syllabus: exam?.syllabus ?? "Full NEET syllabus",
    instructions: exam?.instructions ?? DEFAULT_INSTRUCTIONS,
    durationMinutes: String(exam?.durationMinutes ?? 200),
    positiveMarks: String(exam?.positiveMarks ?? 4),
    negativeMarks: String(exam?.negativeMarks ?? 1),
    allowResume: exam?.allowResume ?? true,
    shuffleQuestions: exam?.shuffleQuestions ?? true,
    shuffleOptions: exam?.shuffleOptions ?? true,
    showExplanations: exam?.showExplanations ?? false,
  });
  const [subjects, setSubjects] = useState<SubjectRow[]>(() =>
    options.subjects.map((s) => {
      const cur = exam?.subjects.find((x) => x.subjectId === s.id);
      return {
        subjectId: s.id,
        name: s.name,
        include: exam ? !!cur : isCoreSubject(s.code),
        questionCount: String(cur?.questionCount ?? 45),
        easyPct: String(cur?.easyPct ?? 30),
        mediumPct: String(cur?.mediumPct ?? 50),
        hardPct: String(cur?.hardPct ?? 20),
        selectionMode: cur?.selectionMode ?? "random",
      };
    })
  );
  const [sessions, setSessions] = useState<SessionRow[]>(() =>
    exam?.sessions.length
      ? exam.sessions.map((s) => ({ id: s.id, batchId: String(s.batchId), scheduledDate: s.scheduledDate ?? "", startTime: (s.startTime ?? "").slice(0, 5), endTime: (s.endTime ?? "").slice(0, 5), registrationOpen: s.registrationOpen, status: s.status }))
      : [{ batchId: options.batches[0] ? String(options.batches[0].id) : "", scheduledDate: "", startTime: "14:00", endTime: "17:20", registrationOpen: true }]
  );
  const [manualIds, setManualIds] = useState<number[]>(exam?.manualQuestionIds ?? []);
  const [picking, setPicking] = useState<SubjectRow | null>(null);
  const { errors, saving, submit } = useSubmit();
  const [mode, setMode] = useState<"draft" | "schedule">("schedule");

  const included = subjects.filter((s) => s.include);
  const totalQ = included.reduce((n, s) => n + (Number(s.questionCount) || 0), 0);
  const totalMarks = totalQ * (Number(f.positiveMarks) || 0);
  const setSub = (i: number, patch: Partial<SubjectRow>) => setSubjects((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const setSes = (i: number, patch: Partial<SessionRow>) => setSessions((rows) => rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  // Keep end time = start time + duration when the user changes start or duration.
  const autoEnd = (start: string, minutes: number) => {
    const [h, m] = start.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return "";
    const t = h * 60 + m + minutes;
    return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  };

  const save = async (schedule: boolean) => {
    setMode(schedule ? "schedule" : "draft");
    const body = {
      ...f,
      code: f.code || undefined,
      durationMinutes: Number(f.durationMinutes),
      positiveMarks: Number(f.positiveMarks),
      negativeMarks: Number(f.negativeMarks),
      syllabus: f.syllabus || null,
      instructions: f.instructions || null,
      subjects: included.map((s) => ({
        subjectId: s.subjectId,
        include: true,
        questionCount: Number(s.questionCount),
        easyPct: Number(s.easyPct),
        mediumPct: Number(s.mediumPct),
        hardPct: Number(s.hardPct),
        selectionMode: s.selectionMode,
        manualQuestionIds: s.selectionMode === "manual" ? manualIds : [],
      })),
      sessions: sessions.map((s) => ({ id: s.id, batchId: Number(s.batchId), scheduledDate: s.scheduledDate || null, startTime: s.startTime || null, endTime: s.endTime || null, registrationOpen: s.registrationOpen })),
      schedule,
    };
    const r = await submit(() => (exam ? http.put(`/api/admin/exams/${exam.id}`, body) : http.post("/api/admin/exams", body)), schedule ? "Examination saved and scheduled" : "Saved as draft");
    if (r) onSaved();
  };
  const subErr = (i: number) => {
    const idx = included.findIndex((s) => s.subjectId === subjects[i].subjectId);
    return idx < 0 ? undefined : errors[`subjects.${idx}.easyPct`] ?? errors[`subjects.${idx}.questionCount`];
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={exam ? `Edit ${exam.code}` : "Create examination"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-light-navy" disabled={saving} onClick={() => void save(false)}>
            {saving && mode === "draft" && <Spinner />} Save draft
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void save(true)}>
            {saving && mode === "schedule" && <Spinner />} Save &amp; schedule
          </button>
        </>
      }
    >
      {(errors.form || errors.subjects || errors.sessions) && <div className="alert alert-error mb-4">{errors.form ?? errors.subjects ?? errors.sessions}</div>}
      <div className="grid md:grid-cols-12 gap-4">
        <Field label="Examination title" required error={errors.title} className="md:col-span-6">
          <Input value={f.title} maxLength={200} placeholder="NEET Model Examination 05" invalid={!!errors.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Code" error={errors.code} hint="Left blank, the next NMX-xx code is used." className="md:col-span-2">
          <Input value={f.code} maxLength={20} placeholder="Auto" onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Syllabus" error={errors.syllabus} className="md:col-span-4">
          <Input value={f.syllabus} maxLength={120} onChange={(e) => setF({ ...f, syllabus: e.target.value })} />
        </Field>
        <Field label="Examination instructions" error={errors.instructions} className="md:col-span-12">
          <Textarea rows={3} value={f.instructions} maxLength={5000} onChange={(e) => setF({ ...f, instructions: e.target.value })} />
        </Field>
      </div>

      <div className="form-section">
        <ListChecks /> Subjects &amp; question selection
      </div>
      <div className="table-wrap border border-line rounded-lg">
        <table className="table-x">
          <thead>
            <tr>
              <th>Include</th>
              <th>Subject</th>
              <th>No. of questions</th>
              <th>Easy %</th>
              <th>Medium %</th>
              <th>Hard %</th>
              <th>Selection</th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((s, i) => (
              <tr key={s.subjectId} className={s.include ? "" : "opacity-50"}>
                <td>
                  <input type="checkbox" className="form-check-input" checked={s.include} onChange={(e) => setSub(i, { include: e.target.checked })} aria-label={`Include ${s.name}`} />
                </td>
                <td className="t-strong">
                  {s.name}
                  {subErr(i) && <div className="invalid-feedback block font-normal">{subErr(i)}</div>}
                </td>
                <td>
                  <Input className="form-control-sm !w-20" type="number" min={1} value={s.questionCount} disabled={!s.include} onChange={(e) => setSub(i, { questionCount: e.target.value })} />
                </td>
                {(["easyPct", "mediumPct", "hardPct"] as const).map((k) => (
                  <td key={k}>
                    <Input className="form-control-sm !w-16" type="number" min={0} max={100} value={s[k]} disabled={!s.include || s.selectionMode === "manual"} onChange={(e) => setSub(i, { [k]: e.target.value })} />
                  </td>
                ))}
                <td>
                  <div className="flex gap-2 items-center">
                    <Select className="form-select-sm !w-auto" value={s.selectionMode} disabled={!s.include} onChange={(e) => setSub(i, { selectionMode: e.target.value as "random" | "manual" })}>
                      <option value="random">Random</option>
                      <option value="manual">Manual</option>
                    </Select>
                    {s.selectionMode === "manual" && s.include && (
                      <button type="button" className="btn btn-link btn-sm !p-0 whitespace-nowrap" onClick={() => setPicking(s)}>
                        Pick questions
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="form-section">
        <BookOpen /> Marking scheme &amp; schedule
      </div>
      <div className="grid md:grid-cols-12 gap-4">
        <Field label="Total questions" className="md:col-span-3">
          <Input value={totalQ} readOnly />
        </Field>
        <Field label="Total marks" className="md:col-span-3">
          <Input value={totalMarks} readOnly />
        </Field>
        <Field label="Positive marking" error={errors.positiveMarks} className="md:col-span-2">
          <Input type="number" min={0} step="0.5" value={f.positiveMarks} onChange={(e) => setF({ ...f, positiveMarks: e.target.value })} />
        </Field>
        <Field label="Negative marking" error={errors.negativeMarks} className="md:col-span-2">
          <Input type="number" min={0} step="0.5" value={f.negativeMarks} onChange={(e) => setF({ ...f, negativeMarks: e.target.value })} />
        </Field>
        <Field label="Duration (min)" error={errors.durationMinutes} className="md:col-span-2">
          <Input
            type="number"
            min={1}
            value={f.durationMinutes}
            onChange={(e) => {
              setF({ ...f, durationMinutes: e.target.value });
              setSessions((rows) => rows.map((r) => (r.startTime ? { ...r, endTime: autoEnd(r.startTime, Number(e.target.value) || 0) } : r)));
            }}
          />
        </Field>
      </div>

      <div className="mt-4 grid gap-3">
        {sessions.map((s, i) => {
          const started = s.status && ["live", "stopped", "ended"].includes(s.status);
          return (
            <div key={s.id ?? `new-${i}`} className="grid md:grid-cols-12 gap-3 items-end bg-bg rounded-xl p-3">
              <Field label={i === 0 ? "Assigned batch" : "Batch"} required error={errors[`sessions.${i}.batchId`]} className="md:col-span-3">
                <Select value={s.batchId} disabled={!!started} onChange={(e) => setSes(i, { batchId: e.target.value })}>
                  {options.batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Scheduled date" error={errors[`sessions.${i}.scheduledDate`]} className="md:col-span-3">
                <Input type="date" value={s.scheduledDate} disabled={!!started} onChange={(e) => setSes(i, { scheduledDate: e.target.value })} />
              </Field>
              <Field label="Start time" error={errors[`sessions.${i}.startTime`]} className="md:col-span-2">
                <Input type="time" value={s.startTime} disabled={!!started} onChange={(e) => setSes(i, { startTime: e.target.value, endTime: autoEnd(e.target.value, Number(f.durationMinutes) || 0) })} />
              </Field>
              <Field label="End time" error={errors[`sessions.${i}.endTime`]} className="md:col-span-2">
                <Input type="time" value={s.endTime} disabled={!!started} onChange={(e) => setSes(i, { endTime: e.target.value })} />
              </Field>
              <div className="md:col-span-2 flex items-center gap-2 pb-2">
                {s.status && <StatusPill status={s.status} />}
                {sessions.length > 1 && !started && (
                  <button type="button" className="btn btn-ghost btn-icon btn-sm text-rose ml-auto" title="Remove batch" onClick={() => setSessions((rows) => rows.filter((_, k) => k !== i))}>
                    <X />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div>
          <button type="button" className="btn btn-link btn-sm !p-0" onClick={() => setSessions((rows) => [...rows, { batchId: options.batches[0] ? String(options.batches[0].id) : "", scheduledDate: rows[0]?.scheduledDate ?? "", startTime: rows[0]?.startTime ?? "14:00", endTime: rows[0]?.endTime ?? "17:20", registrationOpen: true }])}>
            <Plus className="w-4 h-4" /> Add another batch
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-6 mt-5">
        <Switch checked={f.allowResume} onChange={(v) => setF({ ...f, allowResume: v })} label="Allow resume after stop" />
        <Switch checked={f.shuffleQuestions} onChange={(v) => setF({ ...f, shuffleQuestions: v })} label="Shuffle questions" />
        <Switch checked={f.shuffleOptions} onChange={(v) => setF({ ...f, shuffleOptions: v })} label="Shuffle options" />
        <Switch checked={f.showExplanations} onChange={(v) => setF({ ...f, showExplanations: v })} label="Show explanations after result" />
      </div>
      <p className="text-sm text-ink-3 mt-4">“Save &amp; schedule” generates the question paper from the bank and tells the batch. “Save draft” keeps it hidden from students.</p>

      {picking && <QuestionPicker subject={picking} target={Number(picking.questionCount) || 0} value={manualIds} onChange={setManualIds} onClose={() => setPicking(null)} />}
    </Modal>
  );
}

interface PickQ {
  id: number;
  code: string;
  title: string;
  difficulty: string;
  topic: { name: string } | null;
}

function QuestionPicker({ subject, target, value, onChange, onClose }: { subject: SubjectRow; target: number; value: number[]; onChange: (ids: number[]) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const state = useApi<PickQ[]>(`/api/admin/questions${qs({ subjectId: subject.subjectId, status: "active", pageSize: 200, q, sort: "code", order: "asc" })}`);
  const rows = state.data ?? [];
  const pickedHere = rows.filter((r) => value.includes(r.id)).length;
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Pick ${subject.name} questions`}
      footer={
        <button type="button" className="btn btn-navy" onClick={onClose}>
          Done ({pickedHere}/{target})
        </button>
      }
    >
      <div className="flex gap-3 items-center mb-3">
        <SearchBox value={q} onChange={setQ} placeholder="Search questions…" className="flex-1" />
        <span className={`text-sm font-semibold ${pickedHere === target ? "text-green" : "text-rose"}`}>
          {pickedHere} of {target} picked
        </span>
      </div>
      {state.loading && !rows.length ? (
        <LoadingBlock />
      ) : !rows.length ? (
        <EmptyState title="No active questions" message={`Add ${subject.name} questions to the bank first.`} />
      ) : (
        <div className="max-h-[50vh] overflow-y-auto border border-line rounded-lg">
          {rows.map((r) => (
            <label key={r.id} className="flex items-center gap-3 px-3 py-2 border-b border-line last:border-0 hover:bg-bg cursor-pointer text-sm">
              <input type="checkbox" className="form-check-input" checked={value.includes(r.id)} onChange={() => toggle(r.id)} />
              <code className="text-ink-3">{r.code}</code>
              <span className="flex-1">{r.title}</span>
              <small className="text-ink-3">{r.topic?.name}</small>
              <StatusPill status={r.difficulty} dot={false} />
            </label>
          ))}
        </div>
      )}
    </Modal>
  );
}
