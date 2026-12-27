"use client";

import { CheckCheck, CircleCheck, CircleDashed, Megaphone } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useConfirm, useToast } from "@/components/providers";
import { MarksTable, RESULT_STAGE, ResultSessionSelect, type ResultMeta, type ResultRow, type ResultSession } from "@/components/results-shared";
import { EmptyState, LoadingBlock, PageHead, Pagination, Pill, Spinner } from "@/components/ui";
import { useApi, usePaged } from "@/hooks/use-api";
import { http, qs } from "@/lib/client";

export default function PublishView() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<ResultSession[]>("/api/admin/results");
  const sessionId = Number(params.get("session")) || sessions.data?.find((s) => s.resultStatus !== "published")?.id || sessions.data?.[0]?.id || null;
  return (
    <AppShell panel="admin" title="Publish Results" crumb="Result Management">
      <PageHead title="Publish results to students" sub="Students see nothing before the result is published." />
      {sessions.loading && !sessions.data ? (
        <LoadingBlock />
      ) : !sessionId ? (
        <div className="card-x">
          <EmptyState icon={Megaphone} title="Nothing to publish" message="Results appear here after an examination has ended." />
        </div>
      ) : (
        <Publish key={sessionId} sessionId={sessionId} sessions={sessions.data ?? []} onPick={(id) => router.replace(`/admin/results/publish?session=${id}`, { scroll: false })} />
      )}
    </AppShell>
  );
}

function Publish({ sessionId, sessions, onPick }: { sessionId: number; sessions: ResultSession[]; onPick: (id: number) => void }) {
  const [page, setPage] = useState(1);
  const state = usePaged<ResultRow, ResultMeta>(`/api/admin/results/${sessionId}${qs({ page, pageSize: 20 })}`);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const meta = state.meta;
  const status = meta?.session.resultStatus ?? "not_ready";
  const published = status === "published";
  const approved = published || status === "approved";
  const calculated = !!meta?.stats.evaluated;
  const needsApproval = meta?.session.requireApproval ?? true;
  const ready = calculated && !published && (approved || !needsApproval);

  const act = async (action: "approve" | "publish") => {
    const ok = await confirm(
      action === "approve"
        ? { title: "Approve these results?", message: "Approved results can be published. Calculate again first if an answer key was corrected.", confirmText: "Approve", tone: "teal" }
        : {
            title: `Publish ${meta?.session.examTitle}?`,
            message: `Marks are locked after publication. ${meta?.stats.evaluated} students of ${meta?.session.batchName} can see their results and are told by email and dashboard notification.`,
            confirmText: "Publish now",
            tone: "gold",
            acknowledge: "I have reviewed these results.",
          }
    );
    if (!ok) return;
    setBusy(action);
    try {
      await http.post(`/api/admin/sessions/${sessionId}`, { action });
      toast.success(action === "approve" ? "Results approved" : "Result published");
      void state.reload();
    } catch (e) {
      toast.error("Action failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const checks: { label: string; done: boolean }[] = [
    { label: "The examination has ended", done: true },
    { label: "Marks are calculated", done: calculated },
    { label: needsApproval ? "Results are reviewed and approved" : "Results are reviewed", done: approved },
    { label: "Result is published", done: published },
  ];

  return (
    <>
      <div className="grid lg:grid-cols-12 gap-6 mb-6 items-start">
        <div className="card-x lg:col-span-7">
          <div className="card-x-head">
            <h5>Select the result</h5>
            <Pill tone={published ? "violet" : approved ? "green" : calculated ? "teal" : "gray"}>{RESULT_STAGE[status]}</Pill>
          </div>
          <div className="card-x-body">
            <ResultSessionSelect sessions={sessions} value={sessionId} onChange={onPick} />
            <ul className="grid gap-2 my-5">
              {checks.map((c) => (
                <li key={c.label} className={`flex items-center gap-2 text-sm font-semibold ${c.done ? "text-ink" : "text-ink-3"}`}>
                  {c.done ? <CircleCheck className="w-5 h-5 text-green" /> : <CircleDashed className="w-5 h-5" />}
                  {c.label}
                </li>
              ))}
            </ul>
            {!calculated && meta && (
              <Link className="btn btn-light-navy w-full mb-2" href={`/admin/results/calculation?session=${sessionId}`}>
                Calculate now
              </Link>
            )}
            {calculated && !approved && (
              <button type="button" className="btn btn-teal w-full mb-2" disabled={!!busy} onClick={() => void act("approve")}>
                {busy === "approve" ? <Spinner /> : <CircleCheck />} Approve results
              </button>
            )}
            <button type="button" className="btn btn-gold btn-lg w-full" disabled={!ready || !!busy} onClick={() => void act("publish")}>
              {busy === "publish" ? <Spinner /> : published ? <CheckCheck /> : <Megaphone />} {published ? "PUBLISHED" : "PUBLISH RESULT"}
            </button>
          </div>
        </div>
        <div className="card-x lg:col-span-5">
          <div className="card-x-head">
            <h5>What students get</h5>
          </div>
          <div className="card-x-body">
            <ul className="timeline">
              <li className="t-teal">
                <b>My Results opens</b>
                <div className="text-ink-3">Marks, ranks and result status</div>
              </li>
              <li>
                <b>Dashboard notification</b>
                <div className="text-ink-3">A message that the result is ready</div>
              </li>
              <li>
                <b>Result email</b>
                <div className="text-ink-3">Sent to the registered address</div>
              </li>
              <li>
                <b>Scorecard PDF</b>
                <div className="text-ink-3">View, download and print</div>
              </li>
            </ul>
          </div>
        </div>
      </div>
      {calculated && (
        <div className="card-x">
          <div className="card-x-head">
            <h5>Results to publish</h5>
            <Link className="text-sm font-semibold" href={`/admin/results?session=${sessionId}`}>
              Open review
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
