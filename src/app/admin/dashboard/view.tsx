"use client";

import { BadgeCheck, Flag, Hourglass, IndianRupee, Megaphone, Monitor, Plus, Radio, RadioTower, Stethoscope, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { BarChart, DoughnutChart, LineChart, PALETTE } from "@/components/charts";
import { Countdown } from "@/components/countdown";
import { useApi } from "@/hooks/use-api";
import { greeting, inr, inrCompact, num } from "@/lib/format";
import { useAuth } from "@/components/providers";
import { Async, Card, EmptyState, PageHead, Select, StatCard, StatusPill, UserCell } from "@/components/ui";

type Range = "month" | "week" | "year";
interface Dash {
  live: null | { sessionId: number; status: string; exam: string; batch: string; startedAt: string | null; remainingSeconds: number; assigned: number; attempting: number; submitted: number };
  liveCount: number;
  stats: {
    totalStudents: number;
    newInRange: number;
    growth: number | null;
    paidStudents: number;
    conversion: number;
    pendingStudents: number;
    pendingToday: number;
    revenue: number;
    revenueWeek: number;
    totalExams: number;
    batches: number;
    activeExams: number;
    completedExams: number;
    submissions: number;
    publishedResults: number;
    awaitingApproval: number;
  };
  charts: {
    monthly: { label: string; registrations: number; revenue: number }[];
    paymentStatus: { captured: number; pending: number; failed: number; refunded: number };
    subjectAverages: { exam: string; PHY: number | null; CHE: number | null; BOT: number | null; ZOO: number | null; BIO: number | null; added: { code: string; name: string; avg: number }[] }[];
    distribution: null | { exam: string; labels: string[]; counts: number[] };
  };
  recentStudents: { id: number; name: string; regNo: string; email: string; avatarColor: string | null; photoUrl: string | null; batch: { name: string } | null; paymentStatus: string }[];
  recentPayments: { id: number; amount: number; methodLabel: string | null; status: string; student: { name: string; regNo: string; avatarColor: string | null } | null }[];
}

const RANGE_LABEL: Record<Range, string> = { month: "this month", week: "last 7 days", year: "this year" };
const PAY_LABEL: Record<string, string> = { captured: "Paid", created: "Pending", failed: "Failed", refunded: "Refunded" };

export default function AdminDashboard() {
  const [range, setRange] = useState<Range>("month");
  const state = useApi<Dash>(`/api/admin/dashboard?range=${range}`, { pollMs: 30000 });
  const { user, can } = useAuth();

  return (
    <AppShell panel="admin" title="Dashboard">
      <PageHead
        title={`${greeting()}, ${user?.name?.split(" ")[0] ?? ""}`}
        sub="Here's what's happening across your NEET model examinations."
        actions={
          <>
            <Select className="form-select-sm !w-auto" value={range} onChange={(e) => setRange(e.target.value as Range)}>
              <option value="month">This month</option>
              <option value="week">Last 7 days</option>
              <option value="year">This year</option>
            </Select>
            {can("exams.manage") && (
              <Link href="/admin/exams?new=1" className="btn btn-navy btn-sm">
                <Plus /> New examination
              </Link>
            )}
          </>
        }
      />
      <Async state={state}>
        {(d) => {
          const s = d.stats;
          const ps = d.charts.paymentStatus;
          const subjects = (["PHY", "CHE", "BOT", "ZOO", "BIO"] as const).filter((k) => d.charts.subjectAverages.some((e) => e[k] !== null));
          const SUBJECT_NAME: Record<string, string> = { PHY: "Physics", CHE: "Chemistry", BOT: "Botany", ZOO: "Zoology", BIO: "Biology" };
          const SUBJECT_COLOR: Record<string, string> = { PHY: PALETTE.navy, CHE: PALETTE.teal, BOT: PALETTE.green, ZOO: PALETTE.violet, BIO: PALETTE.gold };
          const added = [...new Map(d.charts.subjectAverages.flatMap((e) => e.added).map((a) => [a.code, a.name]))];
          return (
            <>
              {d.live && (
                <div className="live-banner mb-6">
                  <span className={`status-orb ${d.live.status === "live" ? "orb-live" : "orb-stopped"}`} />
                  <div className="flex-1 min-w-[220px]">
                    <b>
                      {d.live.exam} · {d.live.batch} is {d.live.status === "live" ? "LIVE" : "STOPPED"}
                      {d.liveCount > 1 ? ` (+${d.liveCount - 1} more)` : ""}
                    </b>
                    <div className="text-sm text-ink-2">
                      {d.live.startedAt ? `Started ${new Date(d.live.startedAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })} · ` : ""}
                      {d.live.attempting} of {d.live.assigned} attempting · {d.live.submitted} submitted ·{" "}
                      <Countdown key={`${d.live.sessionId}-${d.live.remainingSeconds}`} seconds={d.live.remainingSeconds} running={d.live.status === "live"} /> remaining
                    </div>
                  </div>
                  {can("exams.control") && (
                    <Link href={`/admin/monitoring?session=${d.live.sessionId}`} className="btn btn-ghost btn-sm">
                      <Monitor /> Monitor
                    </Link>
                  )}
                  {can("exams.control") && (
                    <Link href={`/admin/live-control?session=${d.live.sessionId}`} className="btn btn-navy btn-sm">
                      <RadioTower /> Control centre
                    </Link>
                  )}
                </div>
              )}

              <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
                <StatCard
                  icon={Users}
                  tone="navy"
                  label="Total registered students"
                  value={num(s.totalStudents)}
                  delta={s.growth !== null ? `${s.growth >= 0 ? "↑" : "↓"} ${Math.abs(s.growth)}% ${RANGE_LABEL[range]}` : `${s.newInRange} new ${RANGE_LABEL[range]}`}
                  deltaTone={s.growth !== null && s.growth < 0 ? "down" : "up"}
                />
                <StatCard icon={BadgeCheck} tone="green" label="Paid students" value={num(s.paidStudents)} delta={`${s.conversion}% conversion`} deltaTone="muted" />
                <StatCard icon={Hourglass} tone="gold" label="Pending payments" value={num(s.pendingStudents)} delta={`${s.pendingToday} today`} deltaTone={s.pendingToday ? "down" : "muted"} />
                <StatCard icon={IndianRupee} tone="teal" label="Total revenue" value={inrCompact(s.revenue)} delta={`${inrCompact(s.revenueWeek)} this week`} deltaTone="up" />
                <StatCard icon={Stethoscope} tone="violet" label="Total examinations" value={s.totalExams} delta={`${s.batches} batches this series`} deltaTone="muted" />
                <StatCard icon={Radio} tone="rose" label="Active examinations" value={s.activeExams} delta={d.live ? `Live now · ${d.live.batch}` : "None live"} deltaTone={d.live ? "down" : "muted"} />
                <StatCard icon={Flag} tone="navy" label="Completed examinations" value={s.completedExams} delta={`${num(s.submissions)} submissions`} deltaTone="muted" />
                <StatCard icon={Megaphone} tone="green" label="Published results" value={s.publishedResults} delta={s.awaitingApproval ? `${s.awaitingApproval} awaiting approval` : "None awaiting approval"} deltaTone="muted" />
              </div>

              <div className="grid xl:grid-cols-3 gap-6 mb-6">
                <Card className="xl:col-span-2" title="Registrations & revenue">
                  <LineChart
                    labels={d.charts.monthly.map((m) => m.label)}
                    datasets={[
                      { label: "Registrations", data: d.charts.monthly.map((m) => m.registrations), color: PALETTE.navy },
                      { label: "Revenue (₹K)", data: d.charts.monthly.map((m) => m.revenue), color: PALETTE.teal },
                    ]}
                  />
                </Card>
                <Card title="Payment status">
                  <DoughnutChart labels={["Captured", "Pending", "Failed", "Refunded"]} data={[ps.captured, ps.pending, ps.failed, ps.refunded]} colors={[PALETTE.green, PALETTE.gold, PALETTE.rose, PALETTE.violet]} height={200} />
                  <div className="grid gap-2 mt-4 text-sm">
                    {(
                      [
                        ["Captured", ps.captured, PALETTE.green],
                        ["Pending", ps.pending, PALETTE.gold],
                        ["Failed", ps.failed, PALETTE.rose],
                        ["Refunded", ps.refunded, PALETTE.violet],
                      ] as const
                    ).map(([l, v, c]) => (
                      <div key={l} className="flex justify-between">
                        <span className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: c }} /> {l}
                        </span>
                        <b>{num(v)}</b>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>

              <div className="grid xl:grid-cols-2 gap-6 mb-6">
                <Card title="Examination performance" actions={<small className="text-ink-3">Average score by subject</small>}>
                  {d.charts.subjectAverages.length ? (
                    <BarChart labels={d.charts.subjectAverages.map((e) => e.exam)} datasets={[
                      ...subjects.map((k) => ({ label: SUBJECT_NAME[k], data: d.charts.subjectAverages.map((e) => e[k] ?? 0), color: SUBJECT_COLOR[k] })),
                      ...added.map(([code, name]) => ({ label: name, data: d.charts.subjectAverages.map((e) => e.added.find((a) => a.code === code)?.avg ?? 0), color: PALETTE.rose })),
                    ]} height={240} />
                  ) : (
                    <EmptyState title="No results yet" message="Averages appear once results are evaluated." />
                  )}
                </Card>
                <Card title={d.charts.distribution ? `Score distribution — ${d.charts.distribution.exam}` : "Score distribution"}>
                  {d.charts.distribution ? (
                    <BarChart labels={d.charts.distribution.labels} datasets={[{ label: "Students", data: d.charts.distribution.counts, color: PALETTE.teal }]} height={240} />
                  ) : (
                    <EmptyState title="No results yet" message="The distribution appears once results are evaluated." />
                  )}
                </Card>
              </div>

              <div className="grid xl:grid-cols-2 gap-6">
                <Card title="Recent registrations" actions={<Link href="/admin/students" className="text-sm font-semibold">View all</Link>} noBody>
                  <div className="table-wrap">
                    <table className="table-x">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Reg. No.</th>
                          <th>Batch</th>
                          <th>Payment</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.recentStudents.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <UserCell name={r.name} sub={r.email} src={r.photoUrl} color={r.avatarColor} />
                            </td>
                            <td>{r.regNo}</td>
                            <td>{r.batch?.name ?? <span className="text-ink-3">Unassigned</span>}</td>
                            <td>
                              <StatusPill status={r.paymentStatus} />
                            </td>
                          </tr>
                        ))}
                        {!d.recentStudents.length && (
                          <tr>
                            <td colSpan={4} className="text-center text-ink-3">
                              No registrations yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>
                <Card title="Recent payments" actions={<Link href="/admin/payments" className="text-sm font-semibold">View all</Link>} noBody>
                  <div className="table-wrap">
                    <table className="table-x">
                      <thead>
                        <tr>
                          <th>Student</th>
                          <th>Amount</th>
                          <th>Method</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.recentPayments.map((p) => (
                          <tr key={p.id}>
                            <td>{p.student ? <UserCell name={p.student.name} sub={p.student.regNo} color={p.student.avatarColor} /> : "—"}</td>
                            <td className="t-strong">{inr(p.amount)}</td>
                            <td>{p.methodLabel ?? "—"}</td>
                            <td>
                              <StatusPill status={p.status} label={PAY_LABEL[p.status]} />
                            </td>
                          </tr>
                        ))}
                        {!d.recentPayments.length && (
                          <tr>
                            <td colSpan={4} className="text-center text-ink-3">
                              No payments yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </div>
            </>
          );
        }}
      </Async>
    </AppShell>
  );
}
