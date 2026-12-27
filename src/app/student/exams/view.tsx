"use client";

import { Award, Calendar, CircleCheck, Clock, Download, ListOrdered, Lock, CirclePlay, Users } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useApi } from "@/hooks/use-api";
import { fmtClock, fmtDate, fmtDateTime } from "@/lib/format";
import { useAuth } from "@/components/providers";
import { Async, EmptyState, PageHead, Pill, StatusPill } from "@/components/ui";

interface ExamItem {
  sessionId: number;
  exam: { code: string; title: string; durationMinutes: number; totalQuestions: number; totalMarks: number };
  batch: { code: string; name: string };
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  resultStatus: string;
  label: string;
  attempt: { status: string; submittedAt: string | null; submissionCode: string | null } | null;
  result: { totalScore: number; maxScore: number; overallRank: number | null; resultId: number } | null;
  action: "start" | "resume" | "locked" | "submitted" | "result" | "closed";
}

export default function StudentExams() {
  const state = useApi<ExamItem[]>("/api/student/exams", { pollMs: 20000 });
  const { user } = useAuth();
  return (
    <AppShell panel="student" title="My Examination">
      <PageHead title="My examinations" sub={`You can see only the examinations assigned to your batch${user?.student?.batchId ? "" : " (a batch is assigned after your registration is confirmed)"}.`} />
      <Async state={state}>
        {(items) =>
          items.length === 0 ? (
            <div className="card-x">
              <EmptyState icon={Calendar} title="No examinations yet" message="Examinations scheduled for your batch will appear here." />
            </div>
          ) : (
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
              {items.map((e) => (
                <div key={e.sessionId} className="exam-card flex flex-col">
                  <div className="flex justify-between mb-4">
                    {e.action === "result" ? (
                      <Pill tone="violet" dot>
                        Result published
                      </Pill>
                    ) : e.action === "submitted" ? (
                      <Pill tone="green" dot>
                        Submitted
                      </Pill>
                    ) : (
                      <StatusPill status={e.status} label={e.status === "live" ? "LIVE" : e.label} />
                    )}
                    <small className="text-ink-3">{e.exam.code}</small>
                  </div>
                  <h5>{e.exam.title}</h5>
                  <ul className="meta-list my-4 flex-1">
                    <li>
                      <Calendar /> {fmtDate(e.scheduledDate)}
                    </li>
                    {e.action === "result" && e.result ? (
                      <>
                        <li>
                          <CircleCheck /> Submitted {e.attempt?.submittedAt ? `at ${fmtDateTime(e.attempt.submittedAt)}` : ""}
                        </li>
                        <li>
                          <Award /> Score {e.result.totalScore} / {e.result.maxScore}
                          {e.result.overallRank ? ` · Rank ${e.result.overallRank}` : ""}
                        </li>
                      </>
                    ) : e.action === "submitted" ? (
                      <li>
                        <CircleCheck /> Submitted {e.attempt?.submittedAt ? fmtDateTime(e.attempt.submittedAt) : ""} · result pending
                      </li>
                    ) : (
                      <>
                        <li>
                          <Clock /> {fmtClock(e.startTime)} – {fmtClock(e.endTime)} ({e.exam.durationMinutes} min)
                        </li>
                        <li>
                          <ListOrdered /> {e.exam.totalQuestions} questions · {e.exam.totalMarks} marks
                        </li>
                      </>
                    )}
                    <li>
                      <Users /> {e.batch.name}
                    </li>
                  </ul>
                  {e.action === "start" || e.action === "resume" ? (
                    <Link href={`/student/instructions?session=${e.sessionId}`} className="btn btn-navy w-full">
                      <CirclePlay /> {e.action === "resume" ? "Resume examination" : "Start examination"}
                    </Link>
                  ) : e.action === "result" && e.result ? (
                    <div className="flex gap-2">
                      <Link href={`/student/results?result=${e.result.resultId}`} className="btn btn-light-navy flex-1">
                        View result
                      </Link>
                      <Link href={`/scorecard/${e.result.resultId}`} className="btn btn-ghost" title="Scorecard">
                        <Download />
                      </Link>
                    </div>
                  ) : e.action === "submitted" ? (
                    <button type="button" className="btn btn-ghost w-full" disabled>
                      <CircleCheck /> Awaiting result
                    </button>
                  ) : e.action === "closed" ? (
                    <button type="button" className="btn btn-ghost w-full" disabled>
                      Examination closed
                    </button>
                  ) : e.status === "stopped" ? (
                    <button type="button" className="btn btn-ghost w-full" disabled>
                      <Lock /> Paused by the administrator
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost w-full" disabled>
                      <Lock /> Opens when the administrator starts it
                    </button>
                  )}
                </div>
              ))}
            </div>
          )
        }
      </Async>
    </AppShell>
  );
}
