"use client";

import { ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { KEYS } from "@/components/questions/question-form";
import { Async, EmptyState, LoadingBlock, Pill, Select, Tabs, UserCell } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import { qs } from "@/lib/client";

interface Item {
  number: number;
  subjectId: number;
  code: string;
  text: string;
  imageUrl: string | null;
  options: string[];
  correctOption: number;
  selectedOption: number | null;
  explanation: string | null;
}
interface Data {
  examTitle: string;
  batchName: string;
  previousId: number;
  nextId: number;
  subjects: { id: number; code: string; name: string }[];
  questions: Item[];
  result: {
    id: number;
    totalScore: number;
    maxScore: number;
    correct: number;
    incorrect: number;
    unattempted: number;
    batchRank: number | null;
    student: { regNo: string; name: string; avatarColor: string | null } | null;
  };
}

type Filter = "all" | "correct" | "incorrect" | "unanswered";
const outcome = (q: Item): Exclude<Filter, "all"> => (q.selectedOption === null ? "unanswered" : q.selectedOption === q.correctOption ? "correct" : "incorrect");

export default function AnswersView() {
  const params = useSearchParams();
  const session = Number(params.get("session")) || null;
  const result = Number(params.get("result")) || null;
  const data = useApi<Data>(session ? `/api/admin/results/${session}/answers${qs({ result: result ?? "" })}` : null);
  return (
    <AppShell panel="admin" title="Student Answers" crumb="Review Results">
      {!session ? (
        <div className="card-x">
          <EmptyState
            icon={ClipboardList}
            title="Choose a student"
            message="Open the answers from the result tables."
            action={
              <Link className="btn btn-navy btn-sm" href="/admin/results/calculation">
                Open results
              </Link>
            }
          />
        </div>
      ) : (
        <Async state={data}>{(d) => (result && d.result.id !== result ? <LoadingBlock /> : <Answers key={d.result.id} data={d} session={session} />)}</Async>
      )}
    </AppShell>
  );
}

function Answers({ data, session }: { data: Data; session: number }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [subject, setSubject] = useState("");
  const [shown, setShown] = useState(10);
  const r = data.result;
  const go = (id: number) => router.replace(`/admin/results/answers?session=${session}&result=${id}`);

  const inSubject = data.questions.filter((q) => !subject || String(q.subjectId) === subject);
  const list = inSubject.filter((q) => filter === "all" || outcome(q) === filter);
  const count = (f: Filter) => (f === "all" ? inSubject.length : inSubject.filter((q) => outcome(q) === f).length);

  return (
    <>
      <div className="page-head">
        <UserCell name={r.student?.name ?? ""} sub={`${r.student?.regNo} · rank ${r.batchRank ?? "—"} · ${data.batchName}`} color={r.student?.avatarColor} />
        <div className="flex gap-2 flex-wrap">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(data.previousId)}>
            <ChevronLeft /> Previous student
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => go(data.nextId)}>
            Next student <ChevronRight />
          </button>
          <Link className="btn btn-navy btn-sm" href={`/admin/results?session=${session}`}>
            Back to review
          </Link>
        </div>
      </div>
      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <div className="card-x lg:col-span-4">
          <div className="card-x-body text-center">
            <div className="ls-up text-ink-3 mb-2">Total marks</div>
            <div className="font-head font-extrabold text-navy-800 text-5xl">{r.totalScore}</div>
            <small className="text-ink-3">out of {r.maxScore}</small>
            <div className="grid grid-cols-3 gap-2 mt-5">
              {[
                ["Correct", r.correct, "text-green"],
                ["Incorrect", r.incorrect, "text-rose"],
                ["Unanswered", r.unattempted, "text-ink-3"],
              ].map(([label, value, tone]) => (
                <div key={label} className="bg-bg rounded-xl py-3">
                  <b className={`block text-xl ${tone}`}>{value}</b>
                  <small>{label}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="card-x lg:col-span-8">
          <div className="card-x-head">
            <h5>Subject-wise answers</h5>
            <small className="text-ink-3">{data.examTitle}</small>
          </div>
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="!text-center">Correct</th>
                  <th className="!text-center">Incorrect</th>
                  <th className="!text-center">Unanswered</th>
                </tr>
              </thead>
              <tbody>
                {data.subjects.map((s) => {
                  const mine = data.questions.filter((q) => q.subjectId === s.id);
                  return (
                    <tr key={s.id}>
                      <td className="font-semibold">{s.name}</td>
                      <td className="text-center text-green">{mine.filter((q) => outcome(q) === "correct").length}</td>
                      <td className="text-center text-rose">{mine.filter((q) => outcome(q) === "incorrect").length}</td>
                      <td className="text-center text-ink-3">{mine.filter((q) => outcome(q) === "unanswered").length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div className="card-x">
        <div className="card-x-head">
          <Tabs
            value={filter}
            onChange={(v) => {
              setFilter(v);
              setShown(10);
            }}
            tabs={[
              { key: "all", label: "All", count: count("all") },
              { key: "correct", label: "Correct", count: count("correct") },
              { key: "incorrect", label: "Incorrect", count: count("incorrect") },
              { key: "unanswered", label: "Unanswered", count: count("unanswered") },
            ]}
          />
          <Select
            className="form-select-sm !w-auto"
            aria-label="Subject"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setShown(10);
            }}
          >
            <option value="">All subjects</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="card-x-body grid gap-6">
          {!list.length && <EmptyState title="No question here" />}
          {list.slice(0, shown).map((q) => {
            const o = outcome(q);
            return (
              <div key={q.number} className="border-b border-line pb-5 last:border-0">
                <div className="flex justify-between gap-2 flex-wrap mb-2">
                  <b>
                    Question {q.number} <span className="text-ink-3 font-normal">{q.code}</span>
                  </b>
                  <Pill tone={o === "correct" ? "green" : o === "incorrect" ? "rose" : "gray"}>{o === "correct" ? "Correct" : o === "incorrect" ? "Incorrect" : "Unanswered"}</Pill>
                </div>
                <p className="mb-3">{q.text}</p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {q.imageUrl && <img src={q.imageUrl} alt="Figure for this question" className="q-img" />}
                <div className="grid md:grid-cols-2 gap-x-3">
                  {q.options.map((text, i) => (
                    <div key={i} className={`q-opt ${i === q.correctOption ? "right" : ""} ${i === q.selectedOption && i !== q.correctOption ? "!border-rose !bg-rose-soft" : ""}`}>
                      <b>{KEYS[i]}</b>
                      <span className="flex-1">{text}</span>
                      {i === q.selectedOption && <Pill tone="navy">Student&apos;s answer</Pill>}
                    </div>
                  ))}
                </div>
                {q.explanation && <div className="text-sm text-ink-3 mt-1">{q.explanation}</div>}
              </div>
            );
          })}
          {shown < list.length && (
            <button type="button" className="btn btn-ghost justify-self-center" onClick={() => setShown(shown + 20)}>
              Show more ({list.length - shown} left)
            </button>
          )}
        </div>
      </div>
    </>
  );
}
