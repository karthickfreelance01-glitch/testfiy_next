"use client";

import { CalendarCheck, ListChecks, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { useConfirm, useToast } from "@/components/providers";
import { Async, Check, EmptyState, Field, Input, LoadingBlock, PageHead, Pill, Spinner, StatusPill, Switch, Textarea } from "@/components/ui";
import { useApi, useDebounced } from "@/hooks/use-api";
import { useAdminOptions, type AdminOptions } from "@/hooks/use-options";
import { http, qs } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import { isCoreSubject } from "@/lib/subjects";

interface Session {
  id: number;
  batchId: number;
  batch: { code: string; name: string } | null;
  scheduledDate: string | null;
  startTime: string | null;
  endTime: string | null;
  registrationOpen: boolean;
  status: string;
  label: string;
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
  subjects: { subjectId: number; questionCount: number; easyPct: number; mediumPct: number; hardPct: number; selectionMode: "random" | "manual" }[];
  sessions: Session[];
}
interface Detail extends Exam {
  paper: { questionId: number; subjectId: number }[];
  assignedStudents: { id: number; regNo: string; name: string }[];
}

const INSTRUCTIONS =
  "The examination opens only when the administrator starts it. Each correct answer earns 4 marks and each incorrect answer loses 1 mark. Your answers are saved automatically.";
const STARTED = ["live", "stopped", "ended"];
const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export default function ScheduleView() {
  const params = useSearchParams();
  const router = useRouter();
  const id = Number(params.get("id")) || null;
  const exams = useApi<Exam[]>("/api/admin/exams");
  const detail = useApi<Detail>(id ? `/api/admin/exams/${id}` : null);
  const options = useAdminOptions();
  // Remounts the form after a new examination is saved without leaving the page.
  const [round, setRound] = useState(0);
  const editing = id && detail.data?.id === id ? detail.data : null;

  const upcoming = (exams.data ?? []).filter((e) => !e.sessions.length || e.sessions.some((s) => s.status !== "ended"));

  return (
    <AppShell panel="admin" title="Examination Scheduling" crumb="Exam Management">
      <PageHead
        title={editing ? `Edit ${editing.title}` : "Schedule an examination"}
        sub="Set up each examination separately. Students of the assigned batch see it on their dashboard as Upcoming."
        actions={
          <>
            {id && (
              <Link className="btn btn-ghost" href="/admin/exams/schedule">
                New examination
              </Link>
            )}
            <Link className="btn btn-light-navy" href="/admin/exams">
              All examinations
            </Link>
          </>
        }
      />
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8">
          {!options.data || (id && !editing) ? (
            detail.error ? (
              <div className="card-x">
                <EmptyState title="Examination not found" message={detail.error.message} />
              </div>
            ) : (
              <LoadingBlock />
            )
          ) : (
            <ScheduleForm
              key={`${editing?.id ?? "new"}-${round}`}
              exam={editing}
              options={options.data}
              onSaved={(saved) => {
                void exams.reload();
                void detail.reload();
                if (!id) router.replace(`/admin/exams/schedule?id=${saved}`, { scroll: false });
                else setRound((r) => r + 1);
              }}
            />
          )}
        </div>
        <div className="card-x xl:col-span-4">
          <div className="card-x-head">
            <h6>Scheduled examinations</h6>
            <Pill tone="navy">{upcoming.length}</Pill>
          </div>
          <Async state={exams}>
            {() =>
              !upcoming.length ? (
                <EmptyState icon={CalendarCheck} title="Nothing scheduled" />
              ) : (
                <>
                  {upcoming.map((e) => {
                    const s = e.sessions.find((x) => x.status !== "ended") ?? e.sessions[0];
                    return (
                      <Link key={e.id} href={`/admin/exams/schedule?id=${e.id}`} className={`sched ${e.id === id ? "bg-navy-50" : ""}`}>
                        <div className="flex-1 min-w-0">
                          <b className="block text-sm text-ink truncate">{e.title}</b>
                          <span className="block text-xs text-ink-3">
                            {s?.scheduledDate ? `${fmtDate(s.scheduledDate)}, ${hhmm(s.startTime)} – ${hhmm(s.endTime)}` : "No date yet"}
                          </span>
                          <span className="block text-xs text-ink-3">{e.sessions.map((x) => x.batch?.code).filter(Boolean).join(", ")}</span>
                        </div>
                        <StatusPill status={s?.status ?? "draft"} label={s?.label} />
                      </Link>
                    );
                  })}
                </>
              )
            }
          </Async>
        </div>
      </div>
    </AppShell>
  );
}

function ScheduleForm({ exam, options, onSaved }: { exam: Detail | null; options: AdminOptions; onSaved: (id: number) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { errors, saving, submit } = useSubmit();
  const first = exam?.sessions[0];
  const locked = !!exam?.sessions.some((s) => STARTED.includes(s.status));
  const [f, setF] = useState({
    title: exam?.title ?? "",
    date: first?.scheduledDate ?? "",
    start: hhmm(first?.startTime) || "14:00",
    end: hhmm(first?.endTime) || "17:20",
    duration: String(exam?.durationMinutes ?? 200),
    positive: String(exam?.positiveMarks ?? 4),
    negative: String(exam?.negativeMarks ?? 1),
    instructions: exam?.instructions ?? INSTRUCTIONS,
    allowResume: exam?.allowResume ?? true,
    shuffleQuestions: exam?.shuffleQuestions ?? true,
    shuffleOptions: exam?.shuffleOptions ?? true,
    showExplanations: exam?.showExplanations ?? false,
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [batches, setBatches] = useState<number[]>(exam?.sessions.map((s) => s.batchId) ?? []);
  const [people, setPeople] = useState(exam?.assignedStudents ?? []);
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim());
  const found = useApi<{ id: number; regNo: string; name: string }[]>(term.length >= 2 ? `/api/admin/students${qs({ q: term, payment: "paid", pageSize: 8 })}` : null);

  const subjects = exam
    ? exam.subjects
    : options.subjects.filter((s) => isCoreSubject(s.code)).map((s) => ({ subjectId: s.id, questionCount: 45, easyPct: 30, mediumPct: 50, hardPct: 20, selectionMode: "random" as const }));
  const totalQuestions = subjects.reduce((a, s) => a + s.questionCount, 0);

  const save = async (e: FormEvent, schedule: boolean) => {
    e.preventDefault();
    if (!f.title.trim()) return toast.error("Enter the examination title.");
    if (!batches.length) return toast.error("Select at least one batch.");
    if (schedule && !f.date) return toast.error("Choose a date.");
    if (schedule && mins(f.end) <= mins(f.start)) return toast.error("The end time must be after the start time.");
    if (schedule && Number(f.duration) > mins(f.end) - mins(f.start)) return toast.error("The duration is longer than the time between start and end.");
    if (schedule) {
      const names = options.batches.filter((b) => batches.includes(b.id)).map((b) => b.name);
      const ok = await confirm({
        title: "Schedule this examination?",
        message: `${f.title.trim()} on ${fmtDate(f.date)} for ${names.join(", ")}. Students of these batches are told about it.`,
        confirmText: "Schedule",
        tone: "navy",
      });
      if (!ok) return;
    }
    const body = {
      title: f.title.trim(),
      code: exam?.code,
      syllabus: exam?.syllabus ?? null,
      instructions: f.instructions,
      durationMinutes: Number(f.duration),
      positiveMarks: Number(f.positive),
      negativeMarks: Number(f.negative),
      allowResume: f.allowResume,
      shuffleQuestions: f.shuffleQuestions,
      shuffleOptions: f.shuffleOptions,
      showExplanations: f.showExplanations,
      // Questions already in the paper are kept; subjects without any are picked at random.
      subjects: subjects.map((s) => {
        const picked = exam?.paper.filter((p) => p.subjectId === s.subjectId).map((p) => p.questionId) ?? [];
        return {
          subjectId: s.subjectId,
          include: true,
          questionCount: s.questionCount,
          easyPct: s.easyPct,
          mediumPct: s.mediumPct,
          hardPct: s.hardPct,
          selectionMode: picked.length ? "manual" : "random",
          manualQuestionIds: picked.slice(0, s.questionCount),
        };
      }),
      sessions: batches.map((batchId) => {
        const s = exam?.sessions.find((x) => x.batchId === batchId);
        return { id: s?.id, batchId, scheduledDate: f.date || null, startTime: f.start || null, endTime: f.end || null, registrationOpen: s?.registrationOpen ?? true };
      }),
      schedule,
      studentIds: people.map((p) => p.id),
    };
    const r = await submit(
      () => (exam ? http.put<{ id: number }>(`/api/admin/exams/${exam.id}`, body) : http.post<{ id: number }>("/api/admin/exams", body)),
      schedule ? "Examination scheduled" : "Examination saved"
    );
    if (r) onSaved(r.id);
  };

  const scheduled = exam?.sessions.some((s) => s.status === "scheduled");

  return (
    <form className="card-x" noValidate onSubmit={(e) => void save(e, true)}>
      <div className="card-x-body grid gap-6">
        <section className="grid md:grid-cols-12 gap-4">
          <Field label="Examination title" required error={errors.title} className="md:col-span-8">
            <Input value={f.title} maxLength={200} onChange={(e) => set("title", e.target.value)} placeholder="NEET Model Examination 04" />
          </Field>
          <Field label="Examination code" className="md:col-span-4">
            <Input value={exam?.code ?? "Given on save"} readOnly />
          </Field>
          <Field label="Date" required className="md:col-span-3">
            <Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field label="Start time" required className="md:col-span-3">
            <Input type="time" value={f.start} onChange={(e) => set("start", e.target.value)} />
          </Field>
          <Field label="End time" required className="md:col-span-3">
            <Input type="time" value={f.end} onChange={(e) => set("end", e.target.value)} />
          </Field>
          <Field label="Duration (minutes)" error={errors.durationMinutes} className="md:col-span-3">
            <Input type="number" min={10} max={600} value={f.duration} onChange={(e) => set("duration", e.target.value)} />
          </Field>
        </section>

        <section className="grid md:grid-cols-2 gap-4">
          <div>
            <div className="form-label">Batches *</div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {options.batches.map((b) => (
                <Check key={b.id} label={b.name} checked={batches.includes(b.id)} onChange={(v) => setBatches(v ? [...batches, b.id] : batches.filter((x) => x !== b.id))} />
              ))}
            </div>
            {errors.sessions && <div className="invalid-feedback block">{errors.sessions}</div>}
          </div>
          <div>
            <Field label="Individual students (optional)" error={errors.studentIds} hint="Paid students outside these batches.">
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search a name or registration number" />
            </Field>
            {term.length >= 2 && search && (
              <div className="border border-line rounded-lg mt-1 max-h-44 overflow-y-auto">
                {(found.data ?? [])
                  .filter((s) => !people.some((p) => p.id === s.id))
                  .map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setPeople([...people, { id: s.id, regNo: s.regNo, name: s.name }]);
                        setSearch("");
                      }}
                    >
                      {s.name} <span className="text-ink-3">{s.regNo}</span>
                    </button>
                  ))}
                {!found.loading && !found.data?.length && <div className="px-3 py-2 text-sm text-ink-3">No paid student matches.</div>}
              </div>
            )}
            <div className="flex flex-wrap gap-2 mt-2">
              {people.map((p) => (
                <span key={p.id} className="pill pill-navy">
                  {p.name}
                  <button type="button" aria-label={`Remove ${p.name}`} onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>
                    <X />
                  </button>
                </span>
              ))}
            </div>
          </div>
        </section>

        <section className="grid md:grid-cols-12 gap-4">
          <Field label="Total questions" className="md:col-span-3">
            <Input value={totalQuestions} readOnly />
          </Field>
          <Field label="Positive marks" error={errors.positiveMarks} className="md:col-span-3">
            <Input type="number" min={0} step="0.5" value={f.positive} onChange={(e) => set("positive", e.target.value)} />
          </Field>
          <Field label="Negative marks" error={errors.negativeMarks} className="md:col-span-3">
            <Input type="number" min={0} step="0.25" value={f.negative} onChange={(e) => set("negative", e.target.value)} />
          </Field>
          <Field label="Total marks" className="md:col-span-3">
            <Input value={totalQuestions * (Number(f.positive) || 0)} readOnly />
          </Field>
          <div className="md:col-span-12 bg-bg rounded-xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div className="text-sm">
              <b className="block">{exam ? `${exam.paper.length} of ${totalQuestions} questions in the paper` : "Save this examination first, then select its questions"}</b>
              <span className="text-ink-3">Any question not picked by hand is filled from the Question Bank.</span>
            </div>
            {exam && (
              <Link className="btn btn-light-navy btn-sm" href={`/admin/exams/questions?id=${exam.id}`}>
                <ListChecks /> Select questions
              </Link>
            )}
          </div>
        </section>

        <section className="grid gap-3">
          <Field label="Instructions" error={errors.instructions}>
            <Textarea rows={3} maxLength={5000} value={f.instructions} onChange={(e) => set("instructions", e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Switch label="Allow resume after a stop" checked={f.allowResume} onChange={(v) => set("allowResume", v)} />
            <Switch label="Shuffle questions" checked={f.shuffleQuestions} onChange={(v) => set("shuffleQuestions", v)} />
            <Switch label="Shuffle options" checked={f.shuffleOptions} onChange={(v) => set("shuffleOptions", v)} />
            <Switch label="Show answers after the result" checked={f.showExplanations} onChange={(v) => set("showExplanations", v)} />
          </div>
        </section>
      </div>
      <div className="card-x-body border-t border-line flex flex-wrap justify-end gap-2">
        {locked && <span className="text-sm text-ink-3 mr-auto">This examination has started. Its questions are fixed.</span>}
        {!locked && !scheduled && (
          <button type="button" className="btn btn-light-navy" disabled={saving} onClick={(e) => void save(e, false)}>
            Save as draft
          </button>
        )}
        <button type="submit" className="btn btn-navy" disabled={saving}>
          {saving ? <Spinner /> : <CalendarCheck />} {scheduled || locked ? "Save changes" : "Schedule examination"}
        </button>
      </div>
    </form>
  );
}
