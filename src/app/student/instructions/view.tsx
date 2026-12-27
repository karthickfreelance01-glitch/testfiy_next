"use client";

import { CirclePlay } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useApi, useAction } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { fmtClock, fmtDate } from "@/lib/format";
import { useToast } from "@/components/providers";
import { Async, Card, Check, Select, Spinner, StatusPill } from "@/components/ui";

interface ExamListItem { sessionId: number; exam: { title: string }; status: string; action: string }
interface Instr {
  sessionId: number;
  status: string;
  exam: { code: string; title: string; instructions: string | null; durationMinutes: number; positiveMarks: number; negativeMarks: number; allowResume: boolean; totalQuestions: number; totalMarks: number; subjects: { code: string; name: string; questionCount: number }[] };
  batch: { name: string };
  scheduledDate: string;
  startTime: string;
  endTime: string;
  attempt: { status: string } | null;
  maxTabSwitchWarnings: number;
}

function subjectSentence(subjects: Instr["exam"]["subjects"]) {
  if (!subjects.length) return "";
  const same = subjects.every((s) => s.questionCount === subjects[0].questionCount);
  if (same) return `: ${subjects[0].questionCount} each in ${subjects.map((s) => s.name).join(", ").replace(/, ([^,]*)$/, " and $1")}`;
  return `: ${subjects.map((s) => `${s.questionCount} in ${s.name}`).join(", ")}`;
}

export default function Instructions() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const list = useApi<ExamListItem[]>("/api/student/exams");
  const fromUrl = params.get("session");
  const candidates = (list.data ?? []).filter((e) => e.status !== "ended");
  const sessionId = fromUrl ?? String(candidates.find((e) => e.action === "start" || e.action === "resume")?.sessionId ?? candidates[0]?.sessionId ?? "");
  const state = useApi<Instr>(sessionId ? `/api/student/exams/${sessionId}` : null, { pollMs: 10000 });
  const [ack, setAck] = useState(false);
  const { run, busy } = useAction();

  const proceed = () =>
    run("enter", async () => {
      try {
        await http.post(`/api/exam/${sessionId}/enter`);
        router.push(`/exam/${sessionId}`);
      } catch (e) {
        toast.error("Cannot start yet", (e as Error).message);
        void state.reload();
      }
    });

  return (
    <AppShell panel="student" title="Exam Instructions">
      {!sessionId && !list.loading ? (
        <Card>
          <p className="text-ink-3 text-sm">No examination is scheduled for your batch yet. General rules are shown on the home page.</p>
        </Card>
      ) : (
        <Async state={state}>
          {(d) => {
            const submitted = d.attempt && d.attempt.status !== "in_progress";
            const canEnter = !submitted && (d.status === "live" || (d.status === "stopped" && !!d.attempt));
            return (
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <Card
                    title={
                      <div>
                        <h5>{d.exam.title} — General instructions</h5>
                        <small className="text-ink-3">Read these carefully before you start the examination</small>
                      </div>
                    }
                    actions={
                      candidates.length > 1 ? (
                        <Select className="form-select-sm !w-auto" value={sessionId} onChange={(e) => router.replace(`/student/instructions?session=${e.target.value}`)}>
                          {candidates.map((c) => (
                            <option key={c.sessionId} value={c.sessionId}>
                              {c.exam.title}
                            </option>
                          ))}
                        </Select>
                      ) : undefined
                    }
                  >
                    <div className="flex flex-wrap gap-3 mb-4 text-sm text-ink-2">
                      <StatusPill status={d.status} />
                      <span>
                        {d.batch.name} · {fmtDate(d.scheduledDate)} · {fmtClock(d.startTime)} – {fmtClock(d.endTime)}
                      </span>
                    </div>
                    <ol className="rules">
                      <li>
                        <span>
                          The examination has <b>{d.exam.totalQuestions} questions</b>
                          {subjectSentence(d.exam.subjects)}.
                        </span>
                      </li>
                      <li>
                        <span>
                          The duration is <b>{d.exam.durationMinutes} minutes</b>. The server keeps the official time, and the timer on screen follows it.
                        </span>
                      </li>
                      <li>
                        <span>
                          Each correct answer earns <b>+{d.exam.positiveMarks} marks</b> and each incorrect answer <b>−{d.exam.negativeMarks} mark</b>. Unanswered questions score 0.
                        </span>
                      </li>
                      <li>Choose an option to answer. Your answer is saved on the server straight away.</li>
                      <li>
                        <span>
                          Use <b>Mark for Review</b> to come back to a question later. A marked question that has an answer is still evaluated.
                        </span>
                      </li>
                      <li>Use the question palette to jump to any question. Colours show its status.</li>
                      <li>If you lose your connection, reconnect and log in again. Your answers are kept, but the timer does not pause.</li>
                      <li>
                        <span>
                          If the administrator <b>stops</b> the exam, answering is locked immediately and your saved answers are kept. Your dashboard stays available.
                        </span>
                      </li>
                      <li>
                        <span>
                          You can submit only <b>once</b>. When time runs out, your answers are submitted automatically.
                        </span>
                      </li>
                      <li>
                        Do not open other tabs or applications. Activity is logged for audit{d.maxTabSwitchWarnings ? `, and you will be warned after each tab switch (limit ${d.maxTabSwitchWarnings})` : ""}.
                      </li>
                    </ol>
                    {d.exam.instructions && (
                      <div className="mt-4 bg-bg rounded-xl p-4 text-sm text-ink-2 whitespace-pre-line">
                        <b className="block mb-1 text-ink">Additional instructions</b>
                        {d.exam.instructions}
                      </div>
                    )}
                  </Card>
                </div>
                <div className="grid gap-6 content-start">
                  <Card title={<h6>Question palette legend</h6>}>
                    <div className="legend" style={{ gridTemplateColumns: "1fr" }}>
                      <span>
                        <i className="st-nv">1</i> Not visited
                      </span>
                      <span>
                        <i className="st-skip">2</i> Not answered
                      </span>
                      <span>
                        <i className="st-ans">3</i> Answered
                      </span>
                      <span>
                        <i className="st-rev">4</i> Marked for review
                      </span>
                      <span>
                        <i className="st-ansrev">5</i> Answered &amp; marked for review (will be evaluated)
                      </span>
                    </div>
                  </Card>
                  <div className="card-x card-x-body">
                    {submitted ? (
                      <p className="text-sm text-ink-2">You have already submitted this examination.</p>
                    ) : (
                      <>
                        <div className="mb-4">
                          <Check checked={ack} onChange={setAck} label={<span className="text-sm">I have read and understood the instructions. I agree to follow the examination rules.</span>} />
                        </div>
                        <button type="button" className="btn btn-navy w-full" disabled={!ack || !canEnter || !!busy} onClick={() => void proceed()}>
                          {busy ? <Spinner /> : <CirclePlay />} {d.attempt ? "Resume examination" : "Proceed to examination"}
                        </button>
                        {!canEnter && <p className="text-xs text-ink-3 mt-3 text-center">The button turns on when the administrator starts the examination. This page refreshes automatically.</p>}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          }}
        </Async>
      )}
    </AppShell>
  );
}
