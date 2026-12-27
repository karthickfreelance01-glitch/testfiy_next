"use client";

import { ArrowRight, CircleAlert, CirclePlay, CircleStop, Flag, Info, Megaphone, PencilLine, RotateCw, Send, ShieldCheck, TriangleAlert, UserMinus, Users, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { BoldText } from "@/components/bold-text";
import { useCountdown } from "@/components/countdown";
import { SessionPicker, type SessionOption } from "@/components/session-picker";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { fmtClock, fmtDate, fmtTime, hms } from "@/lib/format";
import { useAuth, useConfirm, useToast } from "@/components/providers";
import { Card, EmptyState, ErrorState, LoadingBlock, PageHead, Pill, Progress, Spinner, StatCard, StatusPill } from "@/components/ui";

interface Overview {
  session: { id: number; status: string; resultStatus: string; scheduledDate: string | null; startTime: string | null; endTime: string | null; startedAt: string | null; stoppedAt: string | null; endedAt: string | null; label: string };
  exam: { id: number; code: string; title: string; durationMinutes: number; positiveMarks: number; negativeMarks: number; allowResume: boolean; totalQuestions: number; totalMarks: number };
  batch: { id: number; code: string; name: string };
  remainingSeconds: number;
  serverTime: string;
  stats: { assigned: number; started: number; attempting: number; submitted: number; disconnected: number; notStarted: number; tabWarnings: number };
  progress: { avgAnswered: number; paperSize: number; bySubject: Record<string, number> };
  results: null | { evaluated: number; highest: number; average: number; qualified: number };
  log: { id: number; at: string; action: string; level: string; message: string; actor: string | null }[];
}
type Action = "start" | "stop" | "resume" | "end" | "publish";
const SUBJECT_NAME: Record<string, string> = { PHY: "Physics", CHE: "Chemistry", BOT: "Botany", ZOO: "Zoology", BIO: "Biology" };
const LEVEL_ICON: Record<string, { icon: typeof Info; cls: string }> = {
  success: { icon: CirclePlay, cls: "text-green" },
  danger: { icon: CircleStop, cls: "text-rose" },
  warning: { icon: TriangleAlert, cls: "text-gold" },
  info: { icon: Info, cls: "text-navy-600" },
};

export default function LiveControl() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<SessionOption[]>("/api/admin/sessions", { pollMs: 30000 });
  const fromUrl = Number(params.get("session")) || null;
  const sessionId = fromUrl ?? sessions.data?.[0]?.id ?? null;
  const state = useApi<Overview>(sessionId ? `/api/admin/sessions/${sessionId}` : null, { pollMs: 4000 });

  const pick = (id: number) => router.replace(`/admin/live-control?session=${id}`, { scroll: false });

  return (
    <AppShell panel="admin" title="Live Exam Control">
      <PageHead
        title="Real-time examination control centre"
        sub="Start, stop, resume and end examinations for each batch. All timing comes from the server."
        actions={sessions.data && sessions.data.length > 0 ? <SessionPicker sessions={sessions.data} value={sessionId} onChange={pick} /> : undefined}
      />
      {sessions.loading && !sessions.data ? (
        <LoadingBlock />
      ) : !sessionId ? (
        <div className="card-x">
          <EmptyState title="No examination sessions" message="Create an examination and assign it to a batch first." action={<Link href="/admin/exams?new=1" className="btn btn-navy btn-sm">Create examination</Link>} />
        </div>
      ) : state.error && !state.data ? (
        <ErrorState error={state.error} onRetry={state.refetch} />
      ) : !state.data ? (
        <LoadingBlock />
      ) : (
        <ControlPanel d={state.data} onChanged={(o) => { state.setData(() => o); void sessions.reload(); }} />
      )}
    </AppShell>
  );
}

function ControlPanel({ d, onChanged }: { d: Overview; onChanged: (o: Overview) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { can } = useAuth();
  const [busy, setBusy] = useState<Action | null>(null);
  const s = d.session;
  const live = s.status === "live";
  const left = useCountdown(d.remainingSeconds, live);
  const total = d.exam.durationMinutes * 60;
  const elapsedPct = total ? Math.min(100, ((total - left) / total) * 100) : 0;

  const act = async (action: Action) => {
    const prompts: Record<Action, { title: string; message: ReactNode; confirmText: string; tone: "navy" | "rose" | "teal" | "gold"; acknowledge?: string }> = {
      start: {
        title: "Start examination?",
        message: (
          <>
            The examination will go <b>LIVE</b> for {d.batch.name} right away and every assigned student will be notified.
          </>
        ),
        confirmText: "Start exam",
        tone: "teal",
      },
      stop: {
        title: "Stop examination now?",
        message: (
          <>
            Answering will be <b>locked immediately</b> for all {d.stats.attempting} active students in {d.batch.name}. Saved answers are kept. Students stay logged in.
          </>
        ),
        confirmText: "Stop exam",
        tone: "rose",
      },
      resume: {
        title: "Resume examination?",
        message: (
          <>
            Students will continue with <b>{hms(d.remainingSeconds)}</b> remaining on the server clock.
          </>
        ),
        confirmText: "Resume exam",
        tone: "gold",
      },
      end: {
        title: "End examination?",
        message: (
          <>
            Every unsubmitted attempt will be <b>auto-submitted</b> and automatic evaluation will start. This cannot be undone.
          </>
        ),
        confirmText: "End & evaluate",
        tone: "navy",
        acknowledge: "I understand this closes the examination for the whole batch.",
      },
      publish: {
        title: "Publish result?",
        message: <>Results and scorecards become visible to every student in {d.batch.name}, and they are notified by email and on their dashboard.</>,
        confirmText: "Publish result",
        tone: "navy",
      },
    };
    if (!(await confirm(prompts[action]))) return;
    setBusy(action);
    try {
      const o = await http.post<Overview>(`/api/admin/sessions/${s.id}`, { action });
      onChanged(o);
      toast.success(
        { start: "Examination started", stop: "Examination stopped", resume: "Examination resumed", end: "Examination ended", publish: "Result published" }[action],
        { start: `${d.exam.title} is LIVE for ${d.batch.name}.`, stop: "Answering is locked. Saved answers are kept.", resume: "Students can continue answering.", end: "All attempts were submitted and evaluated.", publish: "Students can now see their results." }[action]
      );
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const canPublish = s.status === "ended" && s.resultStatus !== "published" && can("results.manage");
  const btn = (action: Action, cls: string, Icon: typeof CirclePlay, label: string, sub: string, enabled: boolean) => (
    <button type="button" className={`control-btn ${cls} w-full`} disabled={!enabled || !!busy} onClick={() => void act(action)}>
      {busy === action ? <Spinner /> : <Icon />}
      {label}
      <small>{sub}</small>
    </button>
  );

  return (
    <>
      <div className="grid xl:grid-cols-12 gap-6 mb-6">
        <Card className="xl:col-span-5" title="Examination status" actions={<StatusPill status={s.status} label={s.status === "live" ? "LIVE" : s.label} />}>
          <div className="text-center py-3">
            <div className="ls-up text-ink-3 mb-2">{s.status === "stopped" ? "Paused — time remaining" : s.status === "ended" ? "Examination ended" : s.status === "live" ? "Server time remaining" : "Duration"}</div>
            <div className={`big-timer ${s.status === "stopped" ? "text-gold" : s.status === "live" && left <= 300 ? "text-rose" : ""}`}>{s.status === "ended" ? "00:00:00" : s.status === "live" || s.status === "stopped" ? hms(left) : hms(total)}</div>
            <div className="text-sm text-ink-3 mt-2">
              {s.scheduledDate ? `${fmtDate(s.scheduledDate)} · ${fmtClock(s.startTime)} – ${fmtClock(s.endTime)}` : "Not scheduled"}
              {s.startedAt ? ` · Started ${fmtTime(s.startedAt)}` : ""}
            </div>
          </div>
          <Progress value={s.status === "ended" ? 100 : s.status === "live" || s.status === "stopped" ? elapsedPct : 0} barClass="bg-navy-grad" height={8} className="my-3" />
          <dl className="kv" style={{ gridTemplateColumns: "140px 1fr" }}>
            <dt>Examination</dt>
            <dd>{d.exam.title}</dd>
            <dt>Batch</dt>
            <dd>
              {d.batch.name} · {d.stats.assigned} students
            </dd>
            <dt>Questions</dt>
            <dd>
              {d.exam.totalQuestions} · {d.exam.totalMarks} marks · +{d.exam.positiveMarks} / −{d.exam.negativeMarks}
            </dd>
            <dt>Resume allowed</dt>
            <dd>{d.exam.allowResume ? <Pill tone="green">Yes</Pill> : <Pill tone="gray">No</Pill>}</dd>
            <dt>Result</dt>
            <dd>
              <StatusPill status={s.resultStatus} />
            </dd>
          </dl>
        </Card>
        <Card
          className="xl:col-span-7"
          title="Admin controls"
          actions={
            <small className="text-ink-3 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Each action is recorded in the audit log
            </small>
          }
        >
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {btn("start", "cb-start", CirclePlay, "START EXAM", s.status === "draft" ? "Schedule it first" : "Go live for batch", s.status === "scheduled")}
            {btn("stop", "cb-stop", CircleStop, "STOP EXAM", "Lock answering now", s.status === "live")}
            {btn("resume", "cb-resume", RotateCw, "RESUME EXAM", d.exam.allowResume ? "Continue the clock" : "Not permitted", s.status === "stopped" && d.exam.allowResume)}
            <div className="col-span-1 md:col-span-1">{btn("end", "cb-end", Flag, "END EXAM", "Close & auto-submit all", s.status === "live" || s.status === "stopped")}</div>
            <div className="col-span-2 md:col-span-2">{btn("publish", "cb-publish", Megaphone, "PUBLISH RESULT", s.resultStatus === "published" ? "Already published" : "After review & approval", canPublish)}</div>
          </div>
          <div className="bg-bg rounded-xl p-4 mt-4 text-sm text-ink-2 flex gap-2">
            <Info className="w-4 h-4 text-navy-800 shrink-0 mt-0.5" />
            <span>
              <b>STOP</b> locks only this examination for the selected batch. Students stay logged in and can keep using their dashboards.
              {s.status === "ended" && s.resultStatus !== "published" && (
                <>
                  {" "}
                  Review results under <Link href={`/admin/results?session=${s.id}`}>Result Management</Link> before publishing.
                </>
              )}
            </span>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Users} tone="navy" label="Assigned" value={d.stats.assigned} />
        <StatCard icon={PencilLine} tone="teal" label="Attempting now" value={d.stats.attempting} />
        <StatCard icon={Send} tone="green" label="Submitted" value={d.stats.submitted} />
        <StatCard icon={UserMinus} tone="gold" label="Not started" value={d.stats.notStarted} />
      </div>

      <div className="grid xl:grid-cols-12 gap-6">
        <Card
          className="xl:col-span-7"
          title="Batch progress"
          actions={
            <Link href={`/admin/monitoring?session=${s.id}`} className="text-sm font-semibold flex items-center gap-1">
              Open full monitor <ArrowRight className="w-4 h-4" />
            </Link>
          }
        >
          <div className="mb-4">
            <div className="flex justify-between text-sm mb-1">
              <span>Average questions answered</span>
              <b>
                {d.progress.avgAnswered} / {d.progress.paperSize || d.exam.totalQuestions}
              </b>
            </div>
            <Progress value={(d.progress.paperSize || d.exam.totalQuestions) ? (d.progress.avgAnswered / (d.progress.paperSize || d.exam.totalQuestions)) * 100 : 0} barClass="!bg-teal" height={8} />
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            {Object.keys(d.progress.bySubject).length ? (
              Object.entries(d.progress.bySubject).map(([code, avg]) => (
                <div key={code} className="bg-bg rounded-xl p-3">
                  <div className="text-ink-3">{SUBJECT_NAME[code] ?? code}</div>
                  <b className="text-lg">{avg}</b> <span className="text-ink-3">avg ans.</span>
                </div>
              ))
            ) : (
              <p className="text-ink-3 col-span-4">No answers yet.</p>
            )}
          </div>
          <div className="flex gap-4 flex-wrap mt-5 text-sm">
            <span className="flex items-center gap-1">
              <Wifi className="w-4 h-4 text-green" /> {d.stats.attempting} connected
            </span>
            <span className="flex items-center gap-1">
              <WifiOff className="w-4 h-4 text-rose" /> {d.stats.disconnected} reconnecting
            </span>
            <span className="flex items-center gap-1">
              <CircleAlert className="w-4 h-4 text-gold" /> {d.stats.tabWarnings} tab-switch warnings
            </span>
          </div>
          {d.results && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm mt-5 pt-5 border-t border-line">
              <div>
                <div className="text-ink-3">Evaluated</div>
                <b className="text-lg">{d.results.evaluated}</b>
              </div>
              <div>
                <div className="text-ink-3">Highest</div>
                <b className="text-lg">{d.results.highest}</b>
              </div>
              <div>
                <div className="text-ink-3">Average</div>
                <b className="text-lg">{d.results.average}</b>
              </div>
              <div>
                <div className="text-ink-3">Qualified</div>
                <b className="text-lg">{d.results.qualified}</b>
              </div>
            </div>
          )}
        </Card>
        <Card className="xl:col-span-5" title="Live activity log" actions={live ? <Pill tone="teal" dot>Streaming</Pill> : undefined} bodyClass="card-x-body !pt-2">
          {d.log.length === 0 ? (
            <p className="text-sm text-ink-3">No activity yet.</p>
          ) : (
            <div className="log-feed">
              {d.log.map((l) => {
                const ic = LEVEL_ICON[l.level] ?? LEVEL_ICON.info;
                return (
                  <div key={l.id} className="lf">
                    <time>{fmtTime(l.at)}</time>
                    <ic.icon className={`w-4 h-4 shrink-0 mt-0.5 ${ic.cls}`} />
                    <span>
                      <BoldText text={l.message} />
                      {l.actor ? <small className="text-ink-3"> · {l.actor}</small> : null}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
