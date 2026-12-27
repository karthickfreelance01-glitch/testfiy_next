"use client";

import { Archive, Download, Eye, FileQuestionMark, FileSpreadsheet, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { NamedIcon } from "@/components/icon";
import { useSubmit } from "@/components/password-form";
import { useAction, usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { useAdminOptions, type AdminOptions } from "@/hooks/use-options";
import { ApiClientError, download, formBody, http } from "@/lib/client";
import { num } from "@/lib/format";
import { useConfirm, useToast } from "@/components/providers";
import { EmptyState, Field, FilePicker, Input, LoadingBlock, Menu, Modal, PageHead, Pagination, Pill, SearchBox, Select, SortTh, Spinner, StatusPill, Textarea, type Tone } from "@/components/ui";

interface Question {
  id: number;
  code: string;
  subject: { id: number; code: string; name: string; shortName: string } | null;
  subjectId: number;
  topic: { id: number; name: string } | null;
  topicId: number;
  difficulty: string;
  title: string;
  questionText: string;
  imageUrl: string | null;
  options: string[];
  correctOption: number;
  explanation: string | null;
  positiveMarks: number;
  negativeMarks: number;
  status: string;
}
type Meta = { stats: { id: number; code: string; name: string; icon: string | null; tone: string | null; count: number }[]; totalQuestions: number };
const KEYS = "ABCD";
const IMAGE_MAX = 1024 * 1024;

export default function QuestionsView() {
  const list = useListQuery("/api/admin/questions", { subjectId: "", topicId: "", difficulty: "", status: "" }, { sort: "code", order: "desc" });
  const state = usePaged<Question, Meta>(list.url);
  const options = useAdminOptions();
  const toast = useToast();
  const confirm = useConfirm();
  const { run, busy } = useAction();
  const [editing, setEditing] = useState<Question | "new" | null>(null);
  const [preview, setPreview] = useState<Question | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const topics = useMemo(() => {
    const subs = options.data?.subjects ?? [];
    const pool = list.filters.subjectId ? subs.filter((s) => String(s.id) === String(list.filters.subjectId)) : subs;
    return pool.flatMap((s) => s.topics.map((t) => ({ ...t, subject: s.shortName })));
  }, [options.data, list.filters.subjectId]);

  const remove = async (q: Question) => {
    const ok = await confirm({
      title: "Delete question?",
      message: `${q.code} — "${q.title}". A question already used in an examination is archived instead, so past results stay intact.`,
      confirmText: "Delete",
      tone: "rose",
    });
    if (!ok) return;
    try {
      const r = await http.del<{ archived: boolean }>(`/api/admin/questions/${q.id}`);
      toast.success(r.archived ? "Question archived" : "Question deleted", r.archived ? "It was used in an examination, so it was archived instead." : q.code);
      void state.reload();
    } catch (e) {
      toast.error("Could not delete", (e as Error).message);
    }
  };

  const meta = state.meta;
  return (
    <AppShell panel="admin" title="Question Bank">
      <PageHead
        title="Question bank"
        sub={meta ? `${num(meta.totalQuestions)} questions across ${meta.stats.map((s) => s.name).join(", ")}.` : "Questions for every subject."}
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setImportOpen(true)}>
              <Upload /> Import CSV
            </button>
            <button type="button" className="btn btn-navy" onClick={() => setEditing("new")} disabled={!options.data}>
              <Plus /> Add question
            </button>
          </>
        }
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {(meta?.stats ?? []).map((s) => (
          <button key={s.id} type="button" className={`card-x stat text-left card-hover ${String(list.filters.subjectId) === String(s.id) ? "ring-2 ring-navy-600" : ""}`} onClick={() => list.setFilter("subjectId", String(list.filters.subjectId) === String(s.id) ? "" : String(s.id))}>
            <span className={`ico ico-${(s.tone as Tone) ?? "navy"}`}>
              <NamedIcon name={s.icon} />
            </span>
            <div>
              <div className="lbl">{s.name}</div>
              <div className="val">{num(s.count)}</div>
            </div>
          </button>
        ))}
      </div>
      <div className="card-x">
        <div className="card-x-head">
          <div className="toolbar flex-1">
            <SearchBox value={list.q} onChange={list.setQ} placeholder="Search question text, ID, topic…" className="min-w-[260px]" />
            <Select
              className="form-select-sm !w-auto"
              value={String(list.filters.subjectId)}
              onChange={(e) => {
                list.setFilter("subjectId", e.target.value);
                list.setFilter("topicId", "");
              }}
            >
              <option value="">All subjects</option>
              {options.data?.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.topicId)} onChange={(e) => list.setFilter("topicId", e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {list.filters.subjectId ? t.name : `${t.subject} · ${t.name}`}
                </option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.difficulty)} onChange={(e) => list.setFilter("difficulty", e.target.value)}>
              <option value="">All difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
            <Select className="form-select-sm !w-auto" value={String(list.filters.status)} onChange={(e) => list.setFilter("status", e.target.value)}>
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </div>
        </div>
        {state.loading && !state.rows.length ? (
          <LoadingBlock />
        ) : state.error ? (
          <div className="card-x-body text-rose text-sm">{state.error.message}</div>
        ) : !state.rows.length ? (
          <EmptyState icon={FileQuestionMark} title="No questions found" message="Add a question or import a CSV file." />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <SortTh label="ID" field="code" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th style={{ width: "40%" }}>Question</th>
                  <th>Subject</th>
                  <th>Topic</th>
                  <SortTh label="Difficulty" field="difficulty" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th>Marks</th>
                  <SortTh label="Status" field="status" sort={list.sort} order={list.order} onSort={list.onSort} />
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.rows.map((q) => (
                  <tr key={q.id}>
                    <td className="whitespace-nowrap">
                      <code>{q.code}</code>
                    </td>
                    <td>
                      <button type="button" className="text-left" onClick={() => setPreview(q)}>
                        <b className="block text-ink">{q.title}</b>
                        <span className="text-sm text-ink-3 line-clamp-1">{q.questionText}</span>
                      </button>
                    </td>
                    <td>{q.subject?.shortName ?? "—"}</td>
                    <td>{q.topic?.name ?? "—"}</td>
                    <td>
                      <StatusPill status={q.difficulty} dot={false} />
                    </td>
                    <td className="whitespace-nowrap">
                      +{q.positiveMarks} / −{q.negativeMarks}
                    </td>
                    <td>
                      <StatusPill status={q.status} />
                    </td>
                    <td className="text-end">
                      <Menu
                        items={[
                          { label: "Preview", icon: Eye, onClick: () => setPreview(q) },
                          { label: "Edit", icon: Pencil, onClick: () => setEditing(q) },
                          { label: q.status === "archived" ? "Delete" : "Delete / archive", icon: q.status === "archived" ? Trash2 : Archive, danger: true, onClick: () => void remove(q) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {meta && meta.total > 0 && (
          <div className="card-x-body border-t border-line !py-3">
            <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} pageSize={meta.pageSize} onPage={list.setPage} />
          </div>
        )}
      </div>

      {editing && options.data && (
        <QuestionForm
          question={editing === "new" ? null : editing}
          options={options.data}
          onClose={() => setEditing(null)}
          onSaved={(again) => {
            void state.reload();
            if (!again) setEditing(null);
          }}
        />
      )}
      {preview && <Preview q={preview} onClose={() => setPreview(null)} onEdit={() => { setEditing(preview); setPreview(null); }} />}
      {importOpen && (
        <ImportModal
          onClose={() => setImportOpen(false)}
          onDone={() => {
            void state.reload();
          }}
          busy={busy === "template"}
          onTemplate={() => void run("template", () => download("/api/admin/questions/template").catch((e) => toast.error("Download failed", e.message)))}
        />
      )}
    </AppShell>
  );
}

function blank(options: AdminOptions) {
  const s = options.subjects[0];
  return {
    subjectId: s ? String(s.id) : "",
    topicId: s?.topics[0] ? String(s.topics[0].id) : "",
    difficulty: "medium",
    status: "active",
    title: "",
    questionText: "",
    options: ["", "", "", ""],
    correctOption: 0,
    positiveMarks: "4",
    negativeMarks: "1",
    explanation: "",
  };
}

function QuestionForm({ question, options, onClose, onSaved }: { question: Question | null; options: AdminOptions; onClose: () => void; onSaved: (again: boolean) => void }) {
  const [f, setF] = useState(() =>
    question
      ? {
          subjectId: String(question.subjectId),
          topicId: String(question.topicId),
          difficulty: question.difficulty,
          status: question.status === "archived" ? "inactive" : question.status,
          title: question.title,
          questionText: question.questionText,
          options: [...question.options],
          correctOption: question.correctOption,
          positiveMarks: String(question.positiveMarks),
          negativeMarks: String(question.negativeMarks),
          explanation: question.explanation ?? "",
        }
      : blank(options)
  );
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string>();
  const [removeImage, setRemoveImage] = useState(false);
  const { errors, saving, submit } = useSubmit();
  const [again, setAgain] = useState(false);
  const subject = options.subjects.find((s) => String(s.id) === f.subjectId);
  const previewUrl = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  const currentImage = previewUrl ?? (!removeImage ? question?.imageUrl : null);

  const save = async (e: FormEvent, addAnother = false) => {
    e.preventDefault();
    setAgain(addAnother);
    const data = {
      subjectId: Number(f.subjectId),
      topicId: Number(f.topicId),
      difficulty: f.difficulty,
      status: f.status,
      title: f.title,
      questionText: f.questionText,
      options: f.options,
      correctOption: f.correctOption,
      positiveMarks: Number(f.positiveMarks),
      negativeMarks: Number(f.negativeMarks),
      explanation: f.explanation || null,
    };
    const body = formBody(data, { image }, removeImage && !image ? { removeImage: "1" } : {});
    const r = await submit(() => (question ? http.put(`/api/admin/questions/${question.id}`, body) : http.post("/api/admin/questions", body)), addAnother ? "Saved. Add the next question." : "Question saved to the question bank");
    if (r) {
      if (addAnother) {
        setF({ ...blank(options), subjectId: f.subjectId, topicId: f.topicId, difficulty: f.difficulty, status: f.status });
        setImage(null);
      }
      onSaved(addAnother);
    }
  };
  const optErr = (i: number) => errors[`options.${i}`] ?? (i === 0 ? errors.options : undefined);

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={question ? `Edit question ${question.code}` : "Add question"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          {!question && (
            <button type="button" className="btn btn-light-navy" disabled={saving} onClick={(e) => void save(e, true)}>
              {saving && again && <Spinner />} Save &amp; add another
            </button>
          )}
          <button type="submit" form="q-form" className="btn btn-navy" disabled={saving}>
            {saving && !again && <Spinner />} Save question
          </button>
        </>
      }
    >
      <form id="q-form" onSubmit={(e) => void save(e)} noValidate className="grid md:grid-cols-12 gap-4">
        <Field label="Subject" required error={errors.subjectId} className="md:col-span-3">
          <Select
            value={f.subjectId}
            onChange={(e) => {
              const s = options.subjects.find((x) => String(x.id) === e.target.value);
              setF({ ...f, subjectId: e.target.value, topicId: s?.topics[0] ? String(s.topics[0].id) : "" });
            }}
          >
            {options.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Topic" required error={errors.topicId} className="md:col-span-3">
          <Select value={f.topicId} invalid={!!errors.topicId} onChange={(e) => setF({ ...f, topicId: e.target.value })}>
            {!subject?.topics.length && <option value="">No topics — add one under Question Categories</option>}
            {subject?.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (Class {t.classLevel})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Difficulty" className="md:col-span-3">
          <Select value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: e.target.value })}>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </Select>
        </Field>
        <Field label="Status" className="md:col-span-3">
          <Select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="inactive">Inactive</option>
          </Select>
        </Field>
        <Field label="Question title" required error={errors.title} className="md:col-span-12">
          <Input value={f.title} maxLength={200} invalid={!!errors.title} placeholder="Short title for search, e.g. Friction on inclined plane" onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Question description" required error={errors.questionText} className="md:col-span-8">
          <Textarea rows={6} value={f.questionText} maxLength={5000} invalid={!!errors.questionText} placeholder="Full question text…" onChange={(e) => setF({ ...f, questionText: e.target.value })} />
        </Field>
        <Field label="Question image" error={imageError} className="md:col-span-4">
          <FilePicker
            accept="image/jpeg,image/png"
            maxBytes={IMAGE_MAX}
            label={currentImage ? "Replace diagram" : "Upload diagram"}
            hint="PNG/JPG up to 1 MB"
            // eslint-disable-next-line @next/next/no-img-element
            preview={currentImage ? <img src={currentImage} alt="" className="max-h-28 mx-auto rounded-lg" /> : undefined}
            onFile={(file, err) => {
              setImageError(err);
              if (file) {
                setImage(file);
                setRemoveImage(false);
              }
            }}
          />
          {currentImage && (
            <button
              type="button"
              className="btn btn-link btn-sm text-rose mt-1"
              onClick={() => {
                setImage(null);
                setRemoveImage(true);
              }}
            >
              Remove image
            </button>
          )}
        </Field>
        {f.options.map((o, i) => (
          <Field key={i} label={`Option ${KEYS[i]}`} required error={optErr(i)} className="md:col-span-6">
            <div className="input-group">
              <span className="input-group-text">
                <input type="radio" name="correct" className="form-check-input !mt-0" checked={f.correctOption === i} onChange={() => setF({ ...f, correctOption: i })} aria-label={`Option ${KEYS[i]} is correct`} />
              </span>
              <Input value={o} maxLength={1000} invalid={!!optErr(i)} onChange={(e) => setF({ ...f, options: f.options.map((x, k) => (k === i ? e.target.value : x)) })} />
            </div>
          </Field>
        ))}
        <p className="md:col-span-12 text-sm text-ink-3">Select the radio button next to the correct answer (currently {KEYS[f.correctOption]}).</p>
        <Field label="Positive marks" error={errors.positiveMarks} className="md:col-span-3">
          <Input type="number" min={0} step="0.5" value={f.positiveMarks} onChange={(e) => setF({ ...f, positiveMarks: e.target.value })} />
        </Field>
        <Field label="Negative marks" error={errors.negativeMarks} className="md:col-span-3">
          <Input type="number" min={0} step="0.5" value={f.negativeMarks} onChange={(e) => setF({ ...f, negativeMarks: e.target.value })} />
        </Field>
        <Field label="Explanation" error={errors.explanation} className="md:col-span-12">
          <Textarea rows={3} value={f.explanation} maxLength={5000} placeholder="Shown to students after the result is published" onChange={(e) => setF({ ...f, explanation: e.target.value })} />
        </Field>
      </form>
    </Modal>
  );
}

function Preview({ q, onClose, onEdit }: { q: Question; onClose: () => void; onEdit: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Question preview"
      footer={
        <button type="button" className="btn btn-navy" onClick={onEdit}>
          <Pencil /> Edit
        </button>
      }
    >
      <div className="flex flex-wrap gap-2 mb-4">
        <Pill tone="navy">{q.code}</Pill>
        <Pill tone="gray">{q.subject?.name}</Pill>
        <Pill tone="gray">{q.topic?.name}</Pill>
        <StatusPill status={q.difficulty} dot={false} />
        <Pill tone="green">+{q.positiveMarks}</Pill>
        <Pill tone="rose">−{q.negativeMarks}</Pill>
      </div>
      <p className="q-text !text-base">{q.questionText}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {q.imageUrl && <img src={q.imageUrl} alt="" className="q-img" />}
      {q.options.map((o, i) => (
        <div key={i} className={`opt ${q.correctOption === i ? "selected" : ""}`}>
          <span className="k">{KEYS[i]}</span>
          <span className="flex-1">{o}</span>
          {q.correctOption === i && <Pill tone="green">Correct</Pill>}
        </div>
      ))}
      {q.explanation && (
        <div className="bg-bg rounded-xl p-4 text-sm text-ink-2 mt-4">
          <b className="block text-ink mb-1">Explanation</b>
          {q.explanation}
        </div>
      )}
    </Modal>
  );
}

function ImportModal({ onClose, onDone, onTemplate, busy }: { onClose: () => void; onDone: () => void; onTemplate: () => void; busy: boolean }) {
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string>();
  const [result, setResult] = useState<{ added: number; skipped: { row: number; reason: string }[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const go = async () => {
    if (!file) return setErr("Choose a CSV file.");
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await http.post<{ added: number; skipped: { row: number; reason: string }[] }>("/api/admin/questions/import", fd);
      setResult(r);
      toast.success("Import complete", `${r.added} question${r.added === 1 ? "" : "s"} added, ${r.skipped.length} row${r.skipped.length === 1 ? "" : "s"} skipped.`);
      onDone();
    } catch (e) {
      setErr(e instanceof ApiClientError ? e.message : "Import failed.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Import questions"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {result ? "Close" : "Cancel"}
          </button>
          {!result && (
            <button type="button" className="btn btn-navy" disabled={saving || !file} onClick={() => void go()}>
              {saving && <Spinner />} Upload &amp; import
            </button>
          )}
        </>
      }
    >
      {result ? (
        <div>
          <p className="mb-3">
            <b>{result.added}</b> question{result.added === 1 ? "" : "s"} added · <b>{result.skipped.length}</b> row{result.skipped.length === 1 ? "" : "s"} skipped
          </p>
          {result.skipped.length > 0 && (
            <div className="table-wrap border border-line rounded-lg max-h-64 overflow-y-auto">
              <table className="table-x">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {result.skipped.map((s) => (
                    <tr key={s.row}>
                      <td>{s.row}</td>
                      <td>{s.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          <FilePicker
            accept=".csv,text/csv"
            maxBytes={5 * 1024 * 1024}
            label={file ? file.name : "Drop a CSV file here"}
            hint=".csv · max 5 MB (save Excel sheets as CSV)"
            preview={<FileSpreadsheet className="mx-auto w-8 h-8 text-teal" />}
            onFile={(f, e) => {
              setErr(e);
              setFile(f);
            }}
          />
          {err && <div className="invalid-feedback block mt-2">{err}</div>}
          <div className="bg-bg rounded-xl p-4 text-sm mt-4">
            <b>Required columns:</b> subject, topic, difficulty, question, option_a, option_b, option_c, option_d, correct_answer, positive_marks, negative_marks, explanation
            <div className="mt-2">
              <button type="button" className="btn btn-link btn-sm !p-0" disabled={busy} onClick={onTemplate}>
                {busy ? <Spinner /> : <Download className="w-4 h-4" />} Download template
              </button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
