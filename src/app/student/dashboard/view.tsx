"use client";

import { BadgeCheck, BookCheck, Download, Info, Radio, CirclePlay, Target, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { AppShell } from "@/components/app-shell";
import { useApi } from "@/hooks/use-api";
import { useCountdown } from "@/components/countdown";
import { fmtClock, fmtDate, fmtMobile, greeting, timeAgo } from "@/lib/format";
import { isAddedSubject } from "@/lib/subjects";
import { useToast } from "@/components/providers";
import { Async, Avatar, Card, EmptyState, Pill, Progress, StatCard, StatusPill } from "@/components/ui";

interface Upcoming {
  sessionId: number;
  exam: string;
  code: string;
  batch: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  label: string;
  attemptStatus: string | null;
  totalQuestions: number;
  totalMarks: number;
}
interface Dash {
  user: { name: string; email: string; avatarColor: string | null };
  student: { regNo: string; mobile: string; category: string | null; dob: string | null; city: string | null; state: string | null; photoUrl: string | null; paymentStatus: string };
  batch: { code: string; name: string } | null;
  plan: { name: string; examsIncluded: number } | null;
  live: (Upcoming & { startedAt: string | null; remainingSeconds: number }) | null;
  stats: { taken: number; examsIncluded: number | null; bestScore: number | null; bestMax: number | null; bestRank: number | null; bestRankExam: string | null; accuracy: number | null };
  upcoming: Upcoming[];
  lastResult: { resultId: number; exam: string; batch: string; heldOn: string | null; totalScore: number; maxScore: number; batchRank: number | null; batchTotal: number | null; subjectScores: Record<string, { name?: string; score: number | null; max: number }> } | null;
  notifications: { id: number; title: string; message: string; tone: string | null; createdAt: string }[];
}

const SUBJECT_BARS: [string, string, string][] = [
  ["PHY", "Physics", "bg-navy-grad"],
  ["CHE", "Chemistry", "!bg-teal"],
  ["BOT", "Botany", "!bg-green"],
  ["ZOO", "Zoology", "!bg-violet"],
  ["BIO", "Biology", "!bg-green"],
];
const pad = (n: number) => String(Math.max(0, n)).padStart(2, "0");

function LiveCountdown({ seconds, paused }: { seconds: number; paused: boolean }) {
  const left = useCountdown(seconds, !paused);
  return (
    <div className="countdown">
      <div>
        <b>{pad(Math.floor(left / 3600))}</b>
        <small>Hrs</small>
      </div>
      <div>
        <b>{pad(Math.floor((left % 3600) / 60))}</b>
        <small>Min</small>
      </div>
      <div>
        <b>{pad(left % 60)}</b>
        <small>Sec</small>
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const state = useApi<Dash>("/api/student/dashboard", { pollMs: 15000 });
  const toast = useToast();
  const announced = useRef<number | null>(null);
  useEffect(() => {
    const live = state.data?.live;
    if (live?.status === "live" && announced.current !== live.sessionId && !live.attemptStatus) {
      announced.current = live.sessionId;
      toast.info("Examination started", `${live.exam} is now LIVE for ${live.batch}. You can start now.`);
    }
  }, [state.data, toast]);

  return (
    <AppShell panel="student" title="Dashboard">
      <Async state={state}>
        {(d) => (
          <>
            {d.live && (
              <div className="live-banner mb-6 fade-up">
                <span className="overlay-ico ico-rose !m-0" style={{ width: 56, height: 56 }}>
                  <Radio />
                </span>
                <div className="flex-1 min-w-[220px]">
                  <div className="flex items-center gap-2 mb-1">
                    {d.live.status === "live" ? <Pill live>LIVE NOW</Pill> : <Pill tone="gold" dot>Paused by administrator</Pill>}
                    {d.live.startedAt && <small className="text-ink-3">Started at {new Date(d.live.startedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</small>}
                  </div>
                  <h5 className="mb-0">
                    {d.live.exam} — {d.live.batch}
                  </h5>
                  <small className="text-ink-2">
                    {d.live.totalQuestions} questions · {d.live.totalMarks} marks · Time left on the server clock:
                  </small>
                </div>
                <LiveCountdown seconds={d.live.remainingSeconds} paused={d.live.status !== "live"} />
                {d.live.attemptStatus && d.live.attemptStatus !== "in_progress" ? (
                  <Pill tone="green">Submitted</Pill>
                ) : (
                  <Link href={`/student/instructions?session=${d.live.sessionId}`} className="btn btn-navy btn-lg">
                    <CirclePlay /> {d.live.attemptStatus ? "Resume examination" : "Start examination"}
                  </Link>
                )}
              </div>
            )}

            <div className="grid xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 grid gap-6 content-start">
                <div className="welcome">
                  <div className="relative z-[1]">
                    <div className="flex items-center gap-4 mb-4">
                      <Avatar name={d.user.name} src={d.student.photoUrl} size="lg" className="!bg-white/15 border-2 border-white/30" color="rgba(255,255,255,.15)" />
                      <div>
                        <small style={{ color: "#b9c8e8" }}>{greeting()},</small>
                        <h3 className="text-2xl">{d.user.name}</h3>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div>
                        <div className="k">Registration No.</div>
                        <div className="v">{d.student.regNo}</div>
                      </div>
                      <div>
                        <div className="k">Assigned batch</div>
                        <div className="v">{d.batch?.name ?? "Not assigned yet"}</div>
                      </div>
                      <div>
                        <div className="k">Payment</div>
                        <div className="v flex items-center gap-1">
                          {d.student.paymentStatus === "paid" && <BadgeCheck className="w-4 h-4 text-teal" />}
                          {d.student.paymentStatus === "paid" ? "Paid" : d.student.paymentStatus.charAt(0).toUpperCase() + d.student.paymentStatus.slice(1)}
                        </div>
                      </div>
                      <div>
                        <div className="k">Plan</div>
                        <div className="v">{d.plan?.name ?? "—"}</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <StatCard icon={BookCheck} tone="navy" label="Exams taken" value={d.stats.taken} delta={d.stats.examsIncluded ? `of ${d.stats.examsIncluded} in plan` : undefined} deltaTone="muted" />
                  <StatCard icon={TrendingUp} tone="teal" label="Best score" value={d.stats.bestScore ?? "—"} delta={d.stats.bestMax ? `out of ${d.stats.bestMax}` : undefined} deltaTone="muted" />
                  <StatCard icon={Trophy} tone="violet" label="Best rank" value={d.stats.bestRank ? `#${d.stats.bestRank}` : "—"} delta={d.stats.bestRankExam ?? undefined} deltaTone="muted" />
                  <StatCard icon={Target} tone="gold" label="Accuracy" value={d.stats.accuracy !== null ? `${d.stats.accuracy}%` : "—"} delta="last exam" deltaTone="muted" />
                </div>

                <Card title="Upcoming examinations" actions={<Link href="/student/exams" className="text-sm font-semibold">View all</Link>} noBody>
                  {d.upcoming.length === 0 ? (
                    <EmptyState title="No upcoming examinations" message={d.batch ? "New examinations for your batch will appear here." : "Your batch will be assigned after your registration is confirmed."} />
                  ) : (
                    <div className="table-wrap">
                      <table className="table-x">
                        <thead>
                          <tr>
                            <th>Examination</th>
                            <th>Batch</th>
                            <th>Date & time</th>
                            <th>Status</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {d.upcoming.map((u) => (
                            <tr key={u.sessionId}>
                              <td className="t-strong">{u.exam}</td>
                              <td>{u.batch}</td>
                              <td>
                                {fmtDate(u.scheduledDate)} · {fmtClock(u.startTime)} – {fmtClock(u.endTime)}
                              </td>
                              <td>
                                <StatusPill status={u.status === "draft" ? "closed" : u.status} label={u.label} />
                              </td>
                              <td className="text-end">
                                {u.status === "live" && u.attemptStatus !== "submitted" && u.attemptStatus !== "auto_submitted" ? (
                                  <Link href={`/student/instructions?session=${u.sessionId}`} className="btn btn-navy btn-sm">
                                    Enter
                                  </Link>
                                ) : u.status === "scheduled" ? (
                                  <Link href={`/student/instructions?session=${u.sessionId}`} className="btn btn-ghost btn-sm">
                                    Instructions
                                  </Link>
                                ) : (
                                  <button type="button" className="btn btn-ghost btn-sm" disabled>
                                    Locked
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>

                <Card title="Previous examination history" actions={<Link href="/student/results" className="text-sm font-semibold">All results</Link>}>
                  {!d.lastResult ? (
                    <EmptyState title="No published results yet" message="Your results appear here once the examination cell publishes them." />
                  ) : (
                    <div className="flex flex-wrap gap-6 items-center">
                      <div className="flex-1 min-w-[260px]">
                        <div className="flex justify-between mb-1 gap-2">
                          <b>{d.lastResult.exam}</b>
                          <Pill tone="violet" dot>
                            Result published
                          </Pill>
                        </div>
                        <small className="text-ink-3">
                          {fmtDate(d.lastResult.heldOn)} · {d.lastResult.batch}
                          {d.lastResult.batchRank ? ` · Rank ${d.lastResult.batchRank} of ${d.lastResult.batchTotal ?? "—"}` : ""}
                        </small>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-3 text-sm">
                          {[
                            ...SUBJECT_BARS,
                            ...Object.entries(d.lastResult.subjectScores ?? {})
                              .filter(([c]) => isAddedSubject(c))
                              .map(([c, x]): [string, string, string] => [c, x.name ?? c, "!bg-gold"]),
                          ].filter(([c]) => d.lastResult!.subjectScores?.[c] && !(c === "BIO" && d.lastResult!.subjectScores.BOT)).map(([c, n, cls]) => {
                            const x = d.lastResult!.subjectScores[c];
                            return (
                              <div key={c}>
                                <div className="text-ink-3">{n}</div>
                                <b>{x.score ?? "—"}</b>/{x.max}
                                <Progress value={x.max ? ((x.score ?? 0) / x.max) * 100 : 0} barClass={cls} height={5} className="mt-1" />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="text-center px-3">
                        <div className="font-head font-extrabold text-navy-800" style={{ fontSize: "2.4rem", lineHeight: 1 }}>
                          {d.lastResult.totalScore}
                        </div>
                        <small className="text-ink-3">out of {d.lastResult.maxScore}</small>
                        <div className="mt-2">
                          <Link href={`/scorecard/${d.lastResult.resultId}`} className="btn btn-light-navy btn-sm">
                            <Download /> Scorecard
                          </Link>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </div>

              <div className="grid gap-6 content-start">
                <Card title={<h6>My profile</h6>} actions={<Link href="/student/profile" className="text-sm font-semibold">Edit</Link>}>
                  <dl className="kv" style={{ gridTemplateColumns: "110px 1fr" }}>
                    <dt>Email</dt>
                    <dd className="truncate">{d.user.email}</dd>
                    <dt>Mobile</dt>
                    <dd>{fmtMobile(d.student.mobile)}</dd>
                    <dt>Category</dt>
                    <dd>{d.student.category ?? "—"}</dd>
                    <dt>DOB</dt>
                    <dd>{fmtDate(d.student.dob)}</dd>
                    <dt>City</dt>
                    <dd>{[d.student.city, d.student.state].filter(Boolean).join(", ") || "—"}</dd>
                  </dl>
                </Card>
                <Card title={<h6>Notifications</h6>} actions={<Link href="/student/notifications" className="text-sm font-semibold">All</Link>}>
                  {d.notifications.length === 0 ? (
                    <p className="text-ink-3 text-sm">No notifications yet.</p>
                  ) : (
                    <ul className="timeline">
                      {d.notifications.map((n) => (
                        <li key={n.id} className={n.tone === "rose" ? "t-rose" : n.tone === "teal" || n.tone === "green" ? "t-teal" : n.tone === "gold" ? "t-gold" : ""}>
                          <b>{n.title}</b>
                          <div className="text-ink-3 text-sm">
                            {n.message} · {timeAgo(n.createdAt)}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
                <div className="card-x card-x-body">
                  <h6 className="mb-3 flex items-center gap-2">
                    <Info className="w-4 h-4 text-navy-800" /> Before you start
                  </h6>
                  <ul className="text-sm text-ink-2 pl-4 mb-4 grid gap-2 list-disc">
                    <li>Use a stable internet connection and a charged device.</li>
                    <li>The timer runs on the server. Refreshing the page does not pause it.</li>
                    <li>Each answer saves automatically when you select it.</li>
                    <li>Marks follow the NEET pattern: +4 correct, −1 incorrect.</li>
                  </ul>
                  <Link href="/student/instructions" className="btn btn-ghost btn-sm w-full">
                    Read full instructions
                  </Link>
                </div>
                {d.student.paymentStatus !== "paid" && (
                  <div className="alert alert-warn">
                    <Info />
                    <div>
                      Your fee payment is pending. <Link href="/payment">Complete payment</Link> to confirm your seat.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </Async>
    </AppShell>
  );
}
