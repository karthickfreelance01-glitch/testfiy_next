"use client";

import { LogIn, PencilLine, RadioTower, Send, TriangleAlert, Users, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { SessionPicker, type SessionOption } from "@/components/session-picker";
import { useApi } from "@/hooks/use-api";
import { fmtTime, timeAgo } from "@/lib/format";
import { EmptyState, ErrorState, LoadingBlock, PageHead, Pill, Progress, SearchBox, Select, StatCard, StatusPill, UserCell, type Tone } from "@/components/ui";

interface Row {
  studentId: number;
  name: string;
  regNo: string;
  avatarColor: string | null;
  state: "Attempting" | "Submitted" | "Disconnected" | "Not Started";
  startedAt: string | null;
  submittedAt: string | null;
  answered: number;
  review: number;
  unanswered: number;
  progress: number;
  lastActivityAt: string | null;
  tabSwitches: number;
  disconnects: number;
}
interface Monitor {
  session: { id: number; status: string; label: string };
  exam: { title: string; code: string };
  batch: { name: string; code: string };
  rows: Row[];
  paperSize: number;
  stats: { assigned: number; started: number; attempting: number; submitted: number; disconnected: number; notStarted: number; tabWarnings: number };
  serverTime: string;
}
const STATE_TONE: Record<Row["state"], Tone> = { Attempting: "teal", Submitted: "green", Disconnected: "rose", "Not Started": "gray" };

export default function MonitoringView() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<SessionOption[]>("/api/admin/sessions", { pollMs: 30000 });
  const sessionId = Number(params.get("session")) || sessions.data?.[0]?.id || null;
  const state = useApi<Monitor>(sessionId ? `/api/admin/sessions/${sessionId}/monitor` : null, { pollMs: 5000 });
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("");

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (state.data?.rows ?? []).filter((r) => (!filter || r.state === filter) && (!s || r.name.toLowerCase().includes(s) || r.regNo.toLowerCase().includes(s)));
  }, [state.data, q, filter]);

  const d = state.data;
  const live = d?.session.status === "live";
  return (
    <AppShell panel="admin" title="Exam Monitoring">
      <PageHead
        title={
          <span className="flex items-center gap-2">
            {d && <span className={`status-orb ${live ? "orb-live" : d.session.status === "stopped" ? "orb-stopped" : "bg-line"}`} />}
            {d ? `Live monitor: ${d.exam.title} · ${d.batch.name}` : "Live monitor"}
          </span>
        }
        sub={d ? <>Updates every 5 seconds. <b>Last update {fmtTime(d.serverTime)}</b></> : "Pick an examination and batch."}
        actions={
          <>
            {sessions.data && sessions.data.length > 0 && <SessionPicker sessions={sessions.data} value={sessionId} onChange={(id) => router.replace(`/admin/monitoring?session=${id}`, { scroll: false })} />}
            {sessionId && (
              <Link href={`/admin/live-control?session=${sessionId}`} className="btn btn-navy">
                <RadioTower /> Control centre
              </Link>
            )}
          </>
        }
      />
      {!sessionId && !sessions.loading ? (
        <div className="card-x">
          <EmptyState title="No examination sessions" message="Schedule an examination to monitor it here." />
        </div>
      ) : state.error && !d ? (
        <ErrorState error={state.error} onRetry={state.refetch} />
      ) : !d ? (
        <LoadingBlock />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
            <StatCard icon={Users} tone="navy" label="Assigned" value={d.stats.assigned} />
            <StatCard icon={LogIn} tone="teal" label="Started" value={d.stats.started} />
            <StatCard icon={PencilLine} tone="gold" label="Attempting" value={d.stats.attempting} />
            <StatCard icon={Send} tone="green" label="Submitted" value={d.stats.submitted} />
            <StatCard icon={WifiOff} tone="rose" label="Disconnected" value={d.stats.disconnected} />
          </div>
          <div className="card-x">
            <div className="card-x-head">
              <div className="toolbar flex-1">
                <SearchBox value={q} onChange={setQ} placeholder="Search student…" className="min-w-[240px]" />
                <Select className="form-select-sm !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="">All states</option>
                  <option>Attempting</option>
                  <option>Submitted</option>
                  <option>Disconnected</option>
                  <option>Not Started</option>
                </Select>
              </div>
              <StatusPill status={d.session.status} label={d.session.status === "live" ? "LIVE" : d.session.label} />
            </div>
            {!rows.length ? (
              <EmptyState icon={Users} title="No students" message={d.rows.length ? "No students match this filter." : "No students are assigned to this batch."} />
            ) : (
              <div className="table-wrap">
                <table className="table-x">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>State</th>
                      <th>Started at</th>
                      <th>Answered</th>
                      <th>Review</th>
                      <th>Unanswered</th>
                      <th style={{ width: "18%" }}>Progress</th>
                      <th>Last activity</th>
                      <th>Warnings</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.studentId}>
                        <td>
                          <UserCell name={r.name} sub={r.regNo} color={r.avatarColor} />
                        </td>
                        <td>
                          <Pill tone={STATE_TONE[r.state]} dot>
                            {r.state}
                          </Pill>
                        </td>
                        <td className="whitespace-nowrap">{r.startedAt ? fmtTime(r.startedAt) : "—"}</td>
                        <td className="text-green font-semibold">{r.answered}</td>
                        <td className="text-violet">{r.review}</td>
                        <td className="text-ink-3">{r.state === "Not Started" ? "—" : r.unanswered}</td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Progress value={r.progress} barClass={r.state === "Submitted" ? "!bg-green" : "!bg-teal"} height={6} className="flex-1" />
                            <small className="text-ink-3 w-9 text-right">{r.progress}%</small>
                          </div>
                        </td>
                        <td className="whitespace-nowrap text-sm">{r.lastActivityAt ? timeAgo(r.lastActivityAt, new Date(d.serverTime).getTime()) : "—"}</td>
                        <td>
                          {r.tabSwitches || r.disconnects ? (
                            <span className="flex gap-1 flex-wrap">
                              {r.tabSwitches > 0 && (
                                <Pill tone="gold">
                                  <TriangleAlert className="w-3 h-3" /> {r.tabSwitches} tab
                                </Pill>
                              )}
                              {r.disconnects > 0 && (
                                <Pill tone="rose">
                                  <WifiOff className="w-3 h-3" /> {r.disconnects}
                                </Pill>
                              )}
                            </span>
                          ) : (
                            <span className="text-ink-3">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
