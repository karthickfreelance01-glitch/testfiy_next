"use client";

import { CircleHelp, Download, Eye, FileText } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { downloadPdf, fileSize, openPdf, PDF_TONE, PdfViewer, type Pdf } from "@/components/library";
import { KEYS, type Question } from "@/components/questions/question-form";
import { Async, EmptyState, Pagination, Pill, SearchBox, Select, StatusPill, Switch, Tabs } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import { fmtDate } from "@/lib/format";

const PAGE = 10;

export default function QuestionBankView() {
  const state = useApi<{ pdfs: Pdf[]; questions: Question[] }>("/api/student/question-bank");
  const [view, setView] = useState<"pdfs" | "questions">("pdfs");
  const [q, setQ] = useState("");
  return (
    <AppShell panel="student" title="Question Bank">
      <div className="page-head">
        <div>
          <h4>Question bank</h4>
          <p>Question papers and questions from your examination cell.</p>
        </div>
        <SearchBox value={q} onChange={setQ} placeholder={view === "pdfs" ? "Search a PDF" : "Search a question"} className="min-w-[240px]" />
      </div>
      <Async state={state}>
        {(data) => (
          <>
            <Tabs
              className="mb-5"
              value={view}
              onChange={(v) => {
                setView(v);
                setQ("");
              }}
              tabs={[
                { key: "pdfs", label: "Question PDFs", icon: FileText, count: data.pdfs.length },
                { key: "questions", label: "Questions", icon: CircleHelp, count: data.questions.length },
              ]}
            />
            {view === "pdfs" ? <Pdfs pdfs={data.pdfs} q={q} /> : <Questions questions={data.questions} q={q} />}
          </>
        )}
      </Async>
    </AppShell>
  );
}

function Pdfs({ pdfs, q }: { pdfs: Pdf[]; q: string }) {
  const [subject, setSubject] = useState("");
  const [viewing, setViewing] = useState<Pdf | null>(null);
  const subjects = Object.keys(PDF_TONE).filter((s) => pdfs.some((p) => p.subject === s));
  const term = q.trim().toLowerCase();
  const list = pdfs.filter((p) => (!subject || p.subject === subject) && `${p.title} ${p.subject}`.toLowerCase().includes(term));
  return (
    <>
      <div className="flex flex-wrap gap-2 mb-4">
        {["", ...subjects].map((s) => (
          <button key={s || "all"} type="button" className={`btn btn-sm ${subject === s ? "btn-navy" : "btn-ghost"}`} onClick={() => setSubject(s)}>
            {s === "" ? "All" : s === "All subjects" ? "Full papers" : s}
          </button>
        ))}
      </div>
      {!list.length ? (
        <div className="card-x">
          <EmptyState icon={FileText} title={pdfs.length ? "No PDF matches" : "No question PDF yet"} message={pdfs.length ? undefined : "It appears here when the administrator uploads one."} />
        </div>
      ) : (
        <div className="grid md:grid-cols-2 2xl:grid-cols-3 gap-4">
          {list.map((p) => (
            <div key={p.id} className="card-x card-hover pdf-card">
              <span className={`pdf-ico ${PDF_TONE[p.subject] ?? "ico-navy"}`}>
                <FileText />
              </span>
              <div className="flex-1 min-w-0">
                <b className="block text-ink truncate" title={p.title}>
                  {p.title}
                </b>
                <small className="text-ink-3">
                  {p.subject} · {fileSize(p.size)} · {fmtDate(p.createdAt)}
                </small>
                <div className="flex gap-2 flex-wrap mt-3">
                  <button type="button" className="btn btn-navy btn-sm" onClick={() => openPdf(p, setViewing)}>
                    <Eye /> View
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadPdf(p)}>
                    <Download /> Download
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {viewing && <PdfViewer pdf={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

function Questions({ questions, q }: { questions: Question[]; q: string }) {
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [withImage, setWithImage] = useState(false);
  const [page, setPage] = useState(1);
  const [shown, setShown] = useState<number[]>([]);

  const subjects = [...new Map(questions.map((x) => [x.subjectId, x.subject?.name ?? ""]))];
  const bySubject = questions.filter((x) => !subject || String(x.subjectId) === subject);
  const topics = [...new Set(bySubject.map((x) => x.topic?.name ?? ""))].filter(Boolean).sort();
  const term = q.trim().toLowerCase();
  const list = bySubject.filter(
    (x) => (!topic || x.topic?.name === topic) && (!difficulty || x.difficulty === difficulty) && (!withImage || x.imageUrl) && `${x.questionText} ${x.topic?.name} ${x.code}`.toLowerCase().includes(term)
  );
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(page, totalPages);
  const reset = () => setPage(1);

  return (
    <>
      <div className="toolbar mb-4">
        <Select
          className="form-select-sm !w-auto"
          aria-label="Subject"
          value={subject}
          onChange={(e) => {
            setSubject(e.target.value);
            setTopic("");
            reset();
          }}
        >
          <option value="">All subjects</option>
          {subjects.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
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
          <option value="">Any difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </Select>
        <Switch checked={withImage} onChange={(v) => { setWithImage(v); reset(); }} label="With image only" />
      </div>
      {!list.length ? (
        <div className="card-x">
          <EmptyState icon={CircleHelp} title="No question matches" message="Questions of a coming examination appear after it is over." />
        </div>
      ) : (
        <div className="grid xl:grid-cols-2 gap-4">
          {list.slice((at - 1) * PAGE, at * PAGE).map((x) => {
            const open = shown.includes(x.id);
            return (
              <article key={x.id} className="card-x">
                <div className="card-x-head">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Pill tone="navy">{x.subject?.shortName}</Pill>
                    <Pill tone="gray">{x.topic?.name}</Pill>
                  </div>
                  <StatusPill status={x.difficulty} dot={false} />
                </div>
                <div className="card-x-body">
                  <p className="font-semibold mb-3">{x.questionText}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {x.imageUrl && <img src={x.imageUrl} alt="Figure for this question" className="q-img" />}
                  {x.options.map((o, i) => (
                    <div key={i} className={`q-opt ${open && i === x.correctOption ? "right" : ""}`}>
                      <b>{KEYS[i]}</b>
                      <span>{o}</span>
                    </div>
                  ))}
                  <button type="button" className="btn btn-light-navy btn-sm mt-2" onClick={() => setShown(open ? shown.filter((i) => i !== x.id) : [...shown, x.id])}>
                    {open ? "Hide answer" : "Show answer"}
                  </button>
                  {open && x.explanation && <div className="bg-bg rounded-xl p-3 mt-3 text-sm text-ink-2">{x.explanation}</div>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      {list.length > PAGE && (
        <div className="card-x card-x-body mt-4 !py-3">
          <Pagination page={at} totalPages={totalPages} total={list.length} pageSize={PAGE} onPage={setPage} />
        </div>
      )}
    </>
  );
}
