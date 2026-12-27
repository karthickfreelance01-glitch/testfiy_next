"use client";

import { Archive, Eye, FileQuestionMark, Pencil, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { NamedIcon } from "@/components/icon";
import { KEYS, QuestionForm, type Question } from "@/components/questions/question-form";
import { usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { useAdminOptions } from "@/hooks/use-options";
import { http } from "@/lib/client";
import { num } from "@/lib/format";
import { useConfirm, useToast } from "@/components/providers";
import { EmptyState, LoadingBlock, Menu, Modal, PageHead, Pagination, Pill, SearchBox, Select, SortTh, StatusPill, type Tone } from "@/components/ui";

type Meta = { stats: { id: number; code: string; name: string; icon: string | null; tone: string | null; count: number }[]; totalQuestions: number };

export default function QuestionsView() {
  const list = useListQuery("/api/admin/questions", { subjectId: "", topicId: "", difficulty: "", status: "" }, { sort: "code", order: "desc" });
  const state = usePaged<Question, Meta>(list.url);
  const params = useSearchParams();
  // A search started from the top bar arrives as ?q=
  useEffect(() => {
    const q = params.get("q");
    if (q !== null) list.setQ(q);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  const options = useAdminOptions();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Question | "new" | null>(null);
  const [preview, setPreview] = useState<Question | null>(null);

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
            <Link className="btn btn-ghost" href="/admin/questions/import">
              <Upload /> Import questions
            </Link>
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
          <EmptyState icon={FileQuestionMark} title="No questions found" message="Add a question or import an Excel or CSV file." />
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
    </AppShell>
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
