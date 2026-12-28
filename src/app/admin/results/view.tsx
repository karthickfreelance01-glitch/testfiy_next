"use client";

import { BarChart3, Check, CircleCheck, ClipboardList, FileSpreadsheet, FileText, Megaphone, RefreshCw, SquareCheck, TrendingUp, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { SessionPicker, type SessionOption } from "@/components/session-picker";
import { useApi, usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { download, http } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";
import { addedColumns, addedScore, type AddedScore } from "@/lib/subjects";
import { useConfirm, useToast } from "@/components/providers";
import { EmptyState, LoadingBlock, Pagination, Pill, PageHead, SearchBox, SortTh, Spinner, StatCard, StatusPill, UserCell } from "@/components/ui";

interface ResultSession {
  id: number;
  examTitle: string;
  examCode: string;
  batchName: string;
  batchCode: string;
  resultStatus: string;
}
interface Result {
  id: number;
  rollNo: string | null;
  scorecardNo: string | null;
  student: { id: number; regNo: string; name: string; avatarColor: string | null };
  category: string | null;
  totalScore: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  percentage: number | null;
  percentile: number | null;
  physics: number | null;
  chemistry: number | null;
  biology: number | null;
  addedScores: AddedScore[];
  batchRank: number | null;
  overallRank: number | null;
  qualified: boolean;
}
type Meta = {
  stats: { evaluated: number; highest: number; average: number; qualified: number };
  session: { id: number; status: string; resultStatus: string; examTitle: string; batchName: string; evaluatedAt: string | null; approvedAt: string | null; publishedAt: string | null; requireApproval: boolean };
};
const RESULT_LABEL: Record<string, string> = { not_ready: "Not ready", pending: "Awaiting approval", approved: "Approved", published: "Published" };

export default function ResultsView() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<ResultSession[]>("/api/admin/results");
  const sessionId = Number(params.get("session")) || sessions.data?.[0]?.id || null;
  const options: SessionOption[] = (sessions.data ?? []).map((s) => ({
    id: s.id,
    status: "ended",
    resultStatus: s.resultStatus,
    exam: { id: s.examCode, code: s.examCode, title: s.resultStatus === "published" ? `${s.examTitle} (published)` : s.examTitle },
    batch: { id: s.id, code: s.batchCode, name: s.batchName },
  }));

  return (
    <AppShell panel="admin" title="Result Management">
      <PageHead title="Result review & publication" sub="Results are calculated automatically when an examination ends. Review and approve them before you publish." />
      {sessions.loading && !sessions.data ? (
        <LoadingBlock />
      ) : !sessionId ? (
        <div className="card-x">
          <EmptyState icon={ClipboardList} title="No results yet" message="Results appear here after an examination is ended from the control centre." />
        </div>
      ) : (
        <SessionResults key={sessionId} sessionId={sessionId} options={options} onPick={(id) => router.replace(`/admin/results?session=${id}`, { scroll: false })} onStatus={() => void sessions.reload()} />
      )}
    </AppShell>
  );
}

function SessionResults({ sessionId, options, onPick, onStatus }: { sessionId: number; options: SessionOption[]; onPick: (id: number) => void; onStatus: () => void }) {
  const list = useListQuery(`/api/admin/results/${sessionId}`, {}, { pageSize: 20 });
  const state = usePaged<Result, Meta>(list.url);
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const m = state.meta;
  const rs = m?.session.resultStatus ?? "not_ready";
  const step = rs === "published" ? 6 : rs === "approved" ? 5 : 3;

  const action = async (a: "approve" | "publish" | "recalculate") => {
    const prompt = {
      approve: { title: "Confirm results?", message: "Results will be locked for publication. Recalculate first if any answer key was corrected.", confirmText: "Confirm results", tone: "teal" as const },
      publish: { title: "Publish results?", message: `Students of ${m?.session.batchName} will see their results and scorecards, and receive an email and a dashboard notification.`, confirmText: "Publish now", tone: "navy" as const, acknowledge: "I have reviewed the results." },
      recalculate: { title: "Recalculate results?", message: "Scores, ranks and percentiles are calculated again from the saved answers and the current answer key.", confirmText: "Recalculate", tone: "navy" as const },
    }[a];
    if (!(await confirm(prompt))) return;
    setBusy(a);
    try {
      await http.post(`/api/admin/sessions/${sessionId}`, { action: a });
      toast.success({ approve: "Results confirmed", publish: "Results published", recalculate: "Results recalculated" }[a], a === "recalculate" ? `${m?.stats.evaluated ?? 0} records checked.` : undefined);
      void state.reload();
      onStatus();
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const exportCsv = async () => {
    setBusy("export");
    try {
      await download(`/api/admin/results/${sessionId}/export`);
    } catch (e) {
      toast.error("Export failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const stepCls = (n: number) => (step > n ? "s done" : step === n ? "s active" : "s");
  return (
    <>
      <div className="card-x mb-6">
        <div className="card-x-body">
          <div className="stepper mb-6">
            {["Select exam", "Select batch", "Preview & review", "Confirm", "Publish"].map((label, i) => (
              <span key={label} className="contents">
                {i > 0 && <div className="bar" />}
                <div className={stepCls(i + 1)}>
                  <b>{step > i + 1 ? <Check className="w-4 h-4" /> : i + 1}</b> {label}
                </div>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 items-end justify-between">
            <SessionPicker sessions={options} value={sessionId} onChange={onPick} />
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost" disabled={!!busy || rs === "published"} onClick={() => void action("recalculate")}>
                {busy === "recalculate" ? <Spinner /> : <RefreshCw />} Recalculate
              </button>
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={() => void exportCsv()}>
                {busy === "export" ? <Spinner /> : <FileSpreadsheet />} Export
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Users} tone="navy" label="Evaluated" value={m?.stats.evaluated ?? "—"} />
        <StatCard icon={TrendingUp} tone="green" label="Highest" value={m?.stats.highest ?? "—"} />
        <StatCard icon={BarChart3} tone="teal" label="Average" value={m?.stats.average ?? "—"} />
        <StatCard icon={SquareCheck} tone="gold" label="Qualified (≥ 50th pct.)" value={m?.stats.qualified ?? "—"} />
      </div>

      <div className="card-x">
        <div className="card-x-head">
          <div className="flex items-center gap-3 flex-wrap">
            <h5>Calculated results — preview</h5>
            <SearchBox value={list.q} onChange={list.setQ} placeholder="Search student or scorecard…" className="min-w-[220px]" />
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            <StatusPill status={rs === "pending" ? "awaiting" : rs} label={RESULT_LABEL[rs]} />
            {rs !== "published" && (
              <button type="button" className="btn btn-teal btn-sm" disabled={!!busy || rs === "approved" || rs === "not_ready"} onClick={() => void action("approve")}>
                {busy === "approve" ? <Spinner /> : <CircleCheck />} {rs === "approved" ? "Confirmed" : "Confirm results"}
              </button>
            )}
            <button type="button" className="btn btn-navy btn-sm" disabled={!!busy || rs === "published" || (m?.session.requireApproval && rs !== "approved") || rs === "not_ready"} onClick={() => void action("publish")}>
              {busy === "publish" ? <Spinner /> : <Megaphone />} {rs === "published" ? "Published" : "PUBLISH"}
            </button>
          </div>
        </div>
        {m && (
          <div className="px-5 pb-2 text-xs text-ink-3 flex gap-4 flex-wrap">
            {m.session.evaluatedAt && <span>Evaluated {fmtDateTime(m.session.evaluatedAt)}</span>}
            {m.session.approvedAt && <span>Confirmed {fmtDateTime(m.session.approvedAt)}</span>}
            {m.session.publishedAt && <span>Published {fmtDateTime(m.session.publishedAt)}</span>}
          </div>
        )}
        {state.loading && !state.rows.length ? (
          <LoadingBlock />
        ) : state.error ? (
          <div className="card-x-body text-rose text-sm">{state.error.message}</div>
        ) : !state.rows.length ? (
          <EmptyState title="No results" message={list.q ? "No student matches this search." : "No attempts were evaluated for this batch."} />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Student</th>
                  <th>Category</th>
                  <th className="!text-center">Physics</th>
                  <th className="!text-center">Chemistry</th>
                  <th className="!text-center">Biology</th>
                  {addedColumns(state.rows).map((s) => (
                    <th key={s.code} className="!text-center">{s.name}</th>
                  ))}
                  <th className="!text-center">Correct</th>
                  <th className="!text-center">Wrong</th>
                  <SortTh label="Total" field="total" sort={list.sort} order={list.order} onSort={list.onSort} className="!text-center" />
                  <th className="!text-center">%</th>
                  <th className="!text-center">Percentile</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {state.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <b className={r.batchRank && r.batchRank <= 3 ? "text-gold" : ""}>{r.batchRank ?? "—"}</b>
                      {r.overallRank ? <small className="block text-ink-3">#{r.overallRank} overall</small> : null}
                    </td>
                    <td>
                      <UserCell name={r.student.name} sub={r.student.regNo} color={r.student.avatarColor} />
                    </td>
                    <td>{r.category ?? "—"}</td>
                    <td className="text-center">{r.physics ?? "—"}</td>
                    <td className="text-center">{r.chemistry ?? "—"}</td>
                    <td className="text-center">{r.biology ?? "—"}</td>
                    {addedColumns(state.rows).map((s) => (
                      <td key={s.code} className="text-center">{addedScore(r, s.code) ?? "—"}</td>
                    ))}
                    <td className="text-center text-green">{r.correct}</td>
                    <td className="text-center text-rose">{r.incorrect}</td>
                    <td className="text-center t-strong">
                      {r.totalScore}
                      <small className="text-ink-3 font-normal">/{r.maxScore}</small>
                    </td>
                    <td className="text-center">{r.percentage !== null ? `${Number(r.percentage).toFixed(2)}` : "—"}</td>
                    <td className="text-center">
                      {r.percentile !== null ? Number(r.percentile).toFixed(2) : "—"}
                      {r.qualified && <Pill tone="green" className="ml-1">Q</Pill>}
                    </td>
                    <td className="text-end whitespace-nowrap">
                      <Link href={`/admin/results/answers?session=${sessionId}&result=${r.id}`} className="btn btn-ghost btn-sm mr-1">
                        Answers
                      </Link>
                      <Link href={`/scorecard/${r.id}`} className="btn btn-ghost btn-sm" title="Scorecard">
                        <FileText />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {m && m.total > 0 && (
          <div className="card-x-body border-t border-line !py-3">
            <Pagination page={m.page} totalPages={m.totalPages} total={m.total} pageSize={m.pageSize} onPage={list.setPage} />
          </div>
        )}
      </div>
    </>
  );
}
