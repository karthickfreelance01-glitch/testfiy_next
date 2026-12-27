"use client";

import { Eraser, Lock, Save, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSubmit } from "@/components/password-form";
import { useToast } from "@/components/providers";
import { Async, EmptyState, LoadingBlock, PageHead, Pagination, Progress, SearchBox, Select, Spinner, StatusPill, Switch } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";

interface Question {
  id: number;
  code: string;
  subjectId: number;
  topic: string;
  difficulty: string;
  text: string;
  imageUrl: string | null;
}
interface Paper {
  exam: { id: number; code: string; title: string; positiveMarks: number };
  locked: boolean;
  subjects: { subjectId: number; name: string; need: number }[];
  selected: number[];
  questions: Question[];
}

const PAGE = 15;

export default function SelectQuestionsView() {
  const params = useSearchParams();
  const router = useRouter();
  const exams = useApi<{ id: number; code: string; title: string; sessions: { status: string }[] }[]>("/api/admin/exams");
  const fallback = exams.data?.find((e) => e.sessions.every((s) => ["draft", "scheduled"].includes(s.status)))?.id ?? exams.data?.[0]?.id ?? null;
  const id = Number(params.get("id")) || fallback;
  const paper = useApi<Paper>(id ? `/api/admin/exams/${id}/paper` : null);

  return (
    <AppShell panel="admin" title="Select Questions" crumb="Exam Management">
      <PageHead
        title="Select questions from the bank"
        sub="Each examination keeps its own list. The same question can be used in more than one examination."
        actions={
          <Select className="!w-auto" aria-label="Examination" value={id ?? ""} onChange={(e) => router.replace(`/admin/exams/questions?id=${e.target.value}`, { scroll: false })}>
            {exams.data?.map((e) => (
              <option key={e.id} value={e.id}>
                {e.code} · {e.title}
              </option>
            ))}
          </Select>
        }
      />
      {exams.data && !exams.data.length ? (
        <div className="card-x">
          <EmptyState
            title="No examination yet"
            action={
              <Link className="btn btn-navy btn-sm" href="/admin/exams/schedule">
                Schedule an examination
              </Link>
            }
          />
        </div>
      ) : !id ? (
        <LoadingBlock />
      ) : (
        <Async state={paper}>{(data) => (data.exam.id === id ? <Picker key={id} data={data} onSaved={() => void paper.reload()} /> : <LoadingBlock />)}</Async>
      )}
    </AppShell>
  );
}

function Picker({ data, onSaved }: { data: Paper; onSaved: () => void }) {
  const toast = useToast();
  const { saving, submit } = useSubmit();
  const [selected, setSelected] = useState(() => new Set(data.selected));
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [only, setOnly] = useState(false);
  const [page, setPage] = useState(1);

  const counts = new Map<number, number>();
  for (const x of data.questions) if (selected.has(x.id)) counts.set(x.subjectId, (counts.get(x.subjectId) ?? 0) + 1);
  const count = (id: number) => counts.get(id) ?? 0;
  const need = data.subjects.reduce((a, s) => a + s.need, 0);

  const bySubject = data.questions.filter((x) => !subject || String(x.subjectId) === subject);
  const topics = [...new Set(bySubject.map((x) => x.topic))].filter(Boolean).sort();
  const term = q.trim().toLowerCase();
  const list = bySubject.filter(
    (x) => (!topic || x.topic === topic) && (!difficulty || x.difficulty === difficulty) && (!only || selected.has(x.id)) && `${x.code} ${x.text}`.toLowerCase().includes(term)
  );
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, totalPages);
  const rows = list.slice((at - 1) * PAGE, at * PAGE);

  /** Adds questions while their subject still has room; returns how many did not fit. */
  const choose = (items: Question[], on: boolean) => {
    const next = new Set(selected);
    const used = new Map(counts);
    let full = 0;
    for (const x of items) {
      if (!on) next.delete(x.id);
      else if (!next.has(x.id)) {
        if ((used.get(x.subjectId) ?? 0) >= (data.subjects.find((s) => s.subjectId === x.subjectId)?.need ?? 0)) full++;
        else {
          next.add(x.id);
          used.set(x.subjectId, (used.get(x.subjectId) ?? 0) + 1);
        }
      }
    }
    setSelected(next);
    if (full) toast.warn("Subject is full", `${full} question${full > 1 ? "s were" : " was"} not added.`);
  };

  const fill = () => {
    const next = new Set(selected);
    for (const s of data.subjects) {
      const pool = data.questions.filter((x) => x.subjectId === s.subjectId && !next.has(x.id)).sort(() => Math.random() - 0.5);
      for (const x of pool.slice(0, Math.max(0, s.need - count(s.subjectId)))) next.add(x.id);
    }
    setSelected(next);
  };

  const save = async () => {
    const r = await submit(() => http.put(`/api/admin/exams/${data.exam.id}/paper`, { questionIds: [...selected] }), "Question set saved");
    if (r !== null) onSaved();
  };

  const reset = () => setPage(1);

  return (
    <div className="grid xl:grid-cols-12 gap-6 items-start">
      <div className="card-x xl:col-span-8">
        <div className="card-x-head">
          <div className="toolbar flex-1">
            <SearchBox value={q} onChange={(v) => { setQ(v); reset(); }} placeholder="Search question or ID" className="min-w-[220px]" />
            <Select className="form-select-sm !w-auto" aria-label="Subject" value={subject} onChange={(e) => { setSubject(e.target.value); setTopic(""); reset(); }}>
              <option value="">All subjects</option>
              {data.subjects.map((s) => (
                <option key={s.subjectId} value={s.subjectId}>
                  {s.name}
                </option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" aria-label="Topic" value={topic} onChange={(e) => { setTopic(e.target.value); reset(); }}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
            <Select className="form-select-sm !w-auto" aria-label="Difficulty" value={difficulty} onChange={(e) => { setDifficulty(e.target.value); reset(); }}>
              <option value="">All difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </Select>
            <Switch label="Selected only" checked={only} onChange={(v) => { setOnly(v); reset(); }} />
          </div>
        </div>
        {!rows.length ? (
          <EmptyState title="No question matches" />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <th style={{ width: 44 }}>
                    <input type="checkbox" className="form-check-input" aria-label="Select this page" disabled={data.locked} checked={rows.every((x) => selected.has(x.id))} onChange={(e) => choose(rows, e.target.checked)} />
                  </th>
                  <th>ID</th>
                  <th style={{ width: "50%" }}>Question</th>
                  <th>Topic</th>
                  <th>Difficulty</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id} className={selected.has(x.id) ? "bg-navy-50" : ""}>
                    <td>
                      <input type="checkbox" className="form-check-input" aria-label={`Select ${x.code}`} disabled={data.locked} checked={selected.has(x.id)} onChange={(e) => choose([x], e.target.checked)} />
                    </td>
                    <td className="whitespace-nowrap">
                      <code>{x.code}</code>
                    </td>
                    <td>
                      {x.text}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {x.imageUrl && <img src={x.imageUrl} alt="" className="mt-2 max-h-16 rounded border border-line" />}
                    </td>
                    <td>{x.topic}</td>
                    <td>
                      <StatusPill status={x.difficulty} dot={false} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.length > PAGE && (
          <div className="card-x-body border-t border-line !py-3">
            <Pagination page={at} totalPages={totalPages} total={list.length} pageSize={PAGE} onPage={setPage} />
          </div>
        )}
      </div>

      <div className="card-x xl:col-span-4 xl:sticky xl:top-24">
        <div className="card-x-head">
          <h6>Question set</h6>
        </div>
        <div className="card-x-body">
          <div className="text-center mb-5">
            <div className="font-head font-extrabold text-navy-800 text-4xl">{selected.size}</div>
            <small className="text-ink-3">
              of {need} questions · {selected.size * data.exam.positiveMarks} marks
            </small>
          </div>
          <div className="grid gap-3 mb-5">
            {data.subjects.map((s) => (
              <div key={s.subjectId}>
                <div className="pick-bar">
                  <span>{s.name}</span>
                  <span className={count(s.subjectId) === s.need ? "text-green" : "text-ink-3"}>
                    {count(s.subjectId)} / {s.need}
                  </span>
                </div>
                <Progress value={(count(s.subjectId) / s.need) * 100} />
              </div>
            ))}
          </div>
          <div className="grid gap-2">
            <button type="button" className="btn btn-light-navy" disabled={data.locked || selected.size >= need} onClick={fill}>
              <WandSparkles /> Fill the rest automatically
            </button>
            <button type="button" className="btn btn-ghost" disabled={data.locked || !selected.size} onClick={() => setSelected(new Set())}>
              <Eraser /> Clear selection
            </button>
            <button type="button" className="btn btn-gold" disabled={data.locked || saving} onClick={() => void save()}>
              {saving ? <Spinner /> : <Save />} Save question set
            </button>
          </div>
          <div className="bg-bg rounded-xl p-3 text-sm text-ink-2 mt-4 flex gap-2">
            {data.locked && <Lock className="w-4 h-4 shrink-0" />}
            {data.locked
              ? "This examination has already started, so its questions and answers are fixed."
              : "You can change this set until the examination goes LIVE. Questions left open are filled at random when it starts."}
          </div>
        </div>
      </div>
    </div>
  );
}
