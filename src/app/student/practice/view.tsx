"use client";

import { Brain, Target } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { KEYS, type Question } from "@/components/questions/question-form";
import { Async, EmptyState, Field, Pill, Select } from "@/components/ui";
import { useApi } from "@/hooks/use-api";

export default function PracticeView() {
  const state = useApi<Question[]>("/api/student/practice");
  return (
    <AppShell panel="student" title="Question Practice">
      <div className="page-head">
        <div>
          <h4>Question practice</h4>
          <p>Questions come from examinations that are over. Practice marks do not change your results.</p>
        </div>
      </div>
      <Async state={state}>
        {(pool) =>
          pool.length ? (
            <Practice pool={pool} />
          ) : (
            <div className="card-x">
              <EmptyState icon={Brain} title="Nothing to practise yet" message="Questions appear here after your first examination is over." />
            </div>
          )
        }
      </Async>
    </AppShell>
  );
}

function shuffled<T>(list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function Practice({ pool }: { pool: Question[] }) {
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [count, setCount] = useState("10");
  const [set, setSet] = useState<Question[]>([]);
  const [at, setAt] = useState(0);
  // chosen option per question; null = skipped
  const [given, setGiven] = useState<(number | null)[]>([]);
  const stage = useRef<HTMLDivElement>(null);

  const subjects = [...new Map(pool.map((q) => [q.subjectId, q.subject?.name ?? ""]))];
  const bySubject = pool.filter((q) => !subject || String(q.subjectId) === subject);
  const topics = [...new Set(bySubject.map((q) => q.topic?.name ?? ""))].filter(Boolean).sort();
  const match = bySubject.filter((q) => (!topic || q.topic?.name === topic) && (!difficulty || q.difficulty === difficulty));

  const begin = (list: Question[]) => {
    setSet(list);
    setAt(0);
    setGiven([]);
    stage.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  const start = (e?: FormEvent) => {
    e?.preventDefault();
    begin(shuffled(match).slice(0, Number(count)));
  };
  const answer = (v: number | null) =>
    setGiven((g) => {
      const next = [...g];
      next[at] = v;
      return next;
    });

  const q = set[at];
  const a = given[at];
  const shown = a !== undefined;
  const wrong = set.filter((x, i) => given[i] !== x.correctOption);
  const right = set.length - wrong.length;
  const skipped = given.filter((g) => g === null).length;

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      <form className="card-x lg:col-span-4" onSubmit={start}>
        <div className="card-x-head">
          <h5>Choose a set</h5>
        </div>
        <div className="card-x-body grid gap-4">
          <Field label="Subject">
            <Select
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                setTopic("");
              }}
            >
              <option value="">All subjects</option>
              {subjects.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Topic">
            <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
              <option value="">All topics</option>
              {topics.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Difficulty">
              <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="">Any</option>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </Select>
            </Field>
            <Field label="Questions">
              <Select value={count} onChange={(e) => setCount(e.target.value)}>
                <option>5</option>
                <option>10</option>
                <option>20</option>
                <option>45</option>
              </Select>
            </Field>
          </div>
          <div className="text-sm text-ink-3">{match.length ? `${match.length} questions match` : "No questions match. Change the topic or difficulty."}</div>
          <button type="submit" className="btn btn-gold" disabled={!match.length}>
            Start practice
          </button>
        </div>
      </form>

      <div className="card-x lg:col-span-8" ref={stage}>
        {!set.length ? (
          <EmptyState icon={Brain} title="Pick a subject and start" message="You see the correct answer and the working after each question." />
        ) : !q ? (
          <div className="card-x-body text-center !py-10">
            <span className="overlay-ico ico-gold mx-auto">
              <Target />
            </span>
            <h4 className="mt-3">
              {right} of {set.length} correct
            </h4>
            <p className="text-ink-2">
              {wrong.length - skipped} not correct, {skipped} skipped
            </p>
            <div className="flex justify-center gap-2 flex-wrap mt-4">
              {wrong.length > 0 && (
                <button type="button" className="btn btn-light-navy" onClick={() => begin(wrong)}>
                  Try the {wrong.length} again
                </button>
              )}
              <button type="button" className="btn btn-navy" disabled={!match.length} onClick={() => start()}>
                New set
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="card-x-head">
              <div className="flex items-center gap-2 flex-wrap">
                <b className="font-head">
                  Question {at + 1} of {set.length}
                </b>
                <Pill tone="navy">{q.subject?.shortName}</Pill>
                <Pill tone="gray">{q.topic?.name}</Pill>
              </div>
              <b className="text-sm text-green">{given.filter((g, i) => g === set[i].correctOption).length} correct</b>
            </div>
            <div className="progress !rounded-none !h-1">
              <div className="progress-bar bg-gold !rounded-none" style={{ width: `${((at + Number(shown)) / set.length) * 100}%` }} />
            </div>
            <div className="card-x-body">
              <p className="q-text">{q.questionText}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {q.imageUrl && <img src={q.imageUrl} alt="Figure for this question" className="q-img" />}
              {q.options.map((o, i) => (
                <button key={i} type="button" disabled={shown} className={`opt w-full text-left !cursor-pointer ${shown ? (i === q.correctOption ? "right" : i === a ? "bad" : "") : ""}`} onClick={() => answer(i)}>
                  <span className="k">{KEYS[i]}</span>
                  <span className="flex-1">{o}</span>
                  {shown && i === q.correctOption && <Pill tone="green">Correct answer</Pill>}
                </button>
              ))}
              {shown && (
                <div className="bg-bg rounded-xl p-4 mt-3 text-sm">
                  <b>{a === null ? "Skipped." : a === q.correctOption ? "Correct." : "Not correct."}</b> {q.explanation}
                </div>
              )}
            </div>
            <div className="card-x-body border-t border-line flex justify-between">
              <button type="button" className="btn btn-ghost" disabled={shown} onClick={() => answer(null)}>
                Skip
              </button>
              <button type="button" className="btn btn-navy" disabled={!shown} onClick={() => setAt(at + 1)}>
                {at + 1 === set.length ? "See my score" : "Next question"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
