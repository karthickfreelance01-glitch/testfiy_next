"use client";

import { ArrowRight, Calculator, Check, ClipboardList } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useConfirm, useToast } from "@/components/providers";
import { MarksTable, RESULT_STAGE, ResultSessionSelect, type ResultMeta, type ResultRow, type ResultSession } from "@/components/results-shared";
import { EmptyState, LoadingBlock, PageHead, Pagination, Pill, Spinner } from "@/components/ui";
import { useApi, usePaged } from "@/hooks/use-api";
import { http, qs } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";

const STEPS = ["Submissions collected", "Answers compared with the answer key", "Marks added for each subject", "Ranks worked out"];

export default function CalculationView() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<ResultSession[]>("/api/admin/results");
  const sessionId = Number(params.get("session")) || sessions.data?.[0]?.id || null;
  return (
    <AppShell panel="admin" title="Result Calculation" crumb="Result Management">
      <PageHead title="Calculate results" sub="Marks come from each student's saved answers. An examination appears here after it ends." />
      {sessions.loading && !sessions.data ? (
        <LoadingBlock />
      ) : !sessionId ? (
        <div className="card-x">
          <EmptyState icon={ClipboardList} title="No examination has ended" message="End an examination from Live Exam Control first." />
        </div>
      ) : (
        <Calculation key={sessionId} sessionId={sessionId} sessions={sessions.data ?? []} onPick={(id) => router.replace(`/admin/results/calculation?session=${id}`, { scroll: false })} />
      )}
    </AppShell>
  );
}

function Calculation({ sessionId, sessions, onPick }: { sessionId: number; sessions: ResultSession[]; onPick: (id: number) => void }) {
  const [page, setPage] = useState(1);
  const state = usePaged<ResultRow, ResultMeta>(`/api/admin/results/${sessionId}${qs({ page, pageSize: 20 })}`);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const meta = state.meta;
  const status = meta?.session.resultStatus ?? "not_ready";
  const published = status === "published";
  const calculated = !!meta?.stats.evaluated;

  const calculate = async () => {
    const ok = await confirm({ title: "Calculate results?", message: "Scores, ranks and percentiles are worked out from the saved answers and the current answer key.", confirmText: "Calculate", tone: "navy" });
    if (!ok) return;
    setBusy(true);
    try {
      await http.post(`/api/admin/sessions/${sessionId}`, { action: "recalculate" });
      toast.success("Results calculated", "Review them before you publish.");
      void state.reload();
    } catch (e) {
      toast.error("Could not calculate", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card-x mb-6">
        <div className="card-x-body grid md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8">
            <ResultSessionSelect sessions={sessions} value={sessionId} onChange={onPick} />
          </div>
          <button type="button" className="btn btn-navy md:col-span-4" disabled={busy || published} onClick={() => void calculate()}>
            {busy ? <Spinner /> : <Calculator />} {published ? "Published results are locked" : calculated ? "Calculate again" : "Calculate results"}
          </button>
        </div>
      </div>
      <div className="card-x mb-6">
        <div className="card-x-head">
          <h5>Status</h5>
          <Pill tone={published ? "violet" : status === "approved" ? "green" : calculated ? "teal" : "gray"}>{RESULT_STAGE[status]}</Pill>
        </div>
        <div className="card-x-body">
          <ul className="grid sm:grid-cols-4 gap-3">
            {STEPS.map((s) => (
              <li key={s} className={`flex items-center gap-2 text-sm font-semibold ${calculated ? "text-ink" : "text-ink-3"}`}>
                <span className={`w-6 h-6 rounded-full grid place-items-center shrink-0 ${calculated ? "bg-gold text-navy-900" : "bg-bg"}`}>{calculated && <Check className="w-3.5 h-3.5" />}</span>
                {s}
              </li>
            ))}
          </ul>
          {meta?.session.evaluatedAt && <p className="text-xs text-ink-3 mt-3">Last calculated {fmtDateTime(meta.session.evaluatedAt)}</p>}
          <p className="text-sm text-ink-3 mt-3">Equal totals are ranked by Biology marks, then Chemistry marks, then fewer incorrect answers.</p>
        </div>
      </div>
      {state.error && <div className="card-x card-x-body text-rose text-sm">{state.error.message}</div>}
      {calculated && (
        <div className="card-x">
          <div className="card-x-head">
            <h5>Calculated marks</h5>
            <Link className="btn btn-navy btn-sm" href={`/admin/results?session=${sessionId}`}>
              Continue to review <ArrowRight />
            </Link>
          </div>
          <MarksTable rows={state.rows} sessionId={sessionId} />
          {meta && (
            <div className="card-x-body border-t border-line !py-3">
              <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} pageSize={meta.pageSize} onPage={setPage} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
