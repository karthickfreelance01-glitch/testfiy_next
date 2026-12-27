"use client";

import { Eye, FileHeart, Mail, Palette, RefreshCw, Stethoscope, Zap } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { ScorecardTemplateForm, type ScorecardTemplate } from "@/components/scorecard-template-form";
import { useApi, useDebounced } from "@/hooks/use-api";
import { http, qs } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";
import { useConfirm, useToast } from "@/components/providers";
import { Card, EmptyState, LoadingBlock, Menu, Modal, PageHead, SearchBox, Select, Spinner, StatusPill, UserCell } from "@/components/ui";

interface ResultSession {
  id: number;
  examTitle: string;
  batchName: string;
  batchCode: string;
  resultStatus: string;
}
interface Row {
  id: number;
  scorecardNo: string | null;
  student: { name: string; regNo: string; avatarColor: string | null; email: string };
  totalScore: number;
  maxScore: number;
  batchRank: number | null;
  overallRank: number | null;
  scorecardGeneratedAt: string | null;
  downloads: number;
}

export default function ScorecardsView() {
  const params = useSearchParams();
  const router = useRouter();
  const sessions = useApi<ResultSession[]>("/api/admin/results");
  const template = useApi<ScorecardTemplate>("/api/admin/scorecard-template");
  const sessionId = Number(params.get("session")) || sessions.data?.[0]?.id || null;
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const state = useApi<Row[]>(sessionId ? `/api/admin/scorecards/${sessionId}${qs({ q: dq })}` : null);
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const current = sessions.data?.find((s) => s.id === sessionId);

  const generate = async (resultId?: number) => {
    if (!resultId) {
      const ok = await confirm({ title: "Generate scorecards?", message: `Scorecards for every student in ${current?.batchName} will be (re)issued with a fresh verification code.`, confirmText: "Generate all" });
      if (!ok) return;
    }
    setBusy(resultId ? `gen-${resultId}` : "bulk");
    try {
      const r = await http.post<{ generated: number }>(`/api/admin/scorecards/${sessionId}`, { action: "generate", resultId });
      toast.success(resultId ? "Scorecard regenerated" : "Scorecards generated", `${r.generated} scorecard${r.generated === 1 ? "" : "s"} issued.`);
      void state.reload();
    } catch (e) {
      toast.error("Could not generate", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const email = async (r: Row) => {
    setBusy(`mail-${r.id}`);
    try {
      await http.post(`/api/admin/scorecards/${sessionId}`, { action: "email", resultId: r.id });
      toast.success("Scorecard emailed", r.student.email);
    } catch (e) {
      toast.error("Could not send", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const t = template.data;
  return (
    <AppShell panel="admin" title="Scorecard Management">
      <PageHead
        title="Scorecards"
        sub="Create, preview and reissue NEET-style A4 scorecards with QR verification."
        actions={
          <>
            <button type="button" className="btn btn-ghost" disabled={!t} onClick={() => setTplOpen(true)}>
              <Palette /> Template settings
            </button>
            <button type="button" className="btn btn-navy" disabled={!sessionId || !!busy} onClick={() => void generate()}>
              {busy === "bulk" ? <Spinner /> : <Zap />} Bulk generate
            </button>
          </>
        }
      />
      <div className="grid xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 card-x">
          <div className="card-x-head">
            <div className="toolbar">
              <Select className="form-select-sm !w-auto" value={sessionId ?? ""} onChange={(e) => router.replace(`/admin/scorecards?session=${e.target.value}`, { scroll: false })}>
                {!sessions.data?.length && <option value="">No results yet</option>}
                {sessions.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.examTitle} · {s.batchName}
                  </option>
                ))}
              </Select>
              <SearchBox value={q} onChange={setQ} placeholder="Search…" />
            </div>
            {current && <StatusPill status={current.resultStatus} label={current.resultStatus === "published" ? "Published" : "Not published"} />}
          </div>
          {!sessionId ? (
            <EmptyState icon={FileHeart} title="No scorecards yet" message="Scorecards are available after results are calculated." />
          ) : state.loading && !state.data ? (
            <LoadingBlock />
          ) : state.error ? (
            <div className="card-x-body text-rose text-sm">{state.error.message}</div>
          ) : !state.data?.length ? (
            <EmptyState title="No scorecards" message={q ? "Nothing matches this search." : "No results for this batch."} />
          ) : (
            <div className="table-wrap">
              <table className="table-x">
                <thead>
                  <tr>
                    <th>Scorecard No.</th>
                    <th>Student</th>
                    <th>Total</th>
                    <th>Rank</th>
                    <th>Generated</th>
                    <th>Downloads</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {state.data.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <code>{r.scorecardNo ?? "—"}</code>
                      </td>
                      <td>
                        <UserCell name={r.student.name} sub={r.student.regNo} color={r.student.avatarColor} />
                      </td>
                      <td className="t-strong whitespace-nowrap">
                        {r.totalScore}
                        <small className="text-ink-3 font-normal">/{r.maxScore}</small>
                      </td>
                      <td>{r.batchRank ?? "—"}</td>
                      <td className="whitespace-nowrap text-sm">{r.scorecardGeneratedAt ? fmtDateTime(r.scorecardGeneratedAt) : <span className="text-ink-3">Not issued</span>}</td>
                      <td>{r.downloads}</td>
                      <td className="text-end whitespace-nowrap">
                        <Link href={`/scorecard/${r.id}`} className="btn btn-ghost btn-sm" title="View">
                          <Eye />
                        </Link>
                        <Menu
                          items={[
                            { label: "Regenerate", icon: RefreshCw, onClick: () => void generate(r.id), disabled: !!busy },
                            { label: "Email to student", icon: Mail, onClick: () => void email(r), disabled: !!busy || current?.resultStatus !== "published" },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="xl:col-span-4">
          <Card title={<h6>Template preview</h6>} actions={state.data?.[0] ? <Link href={`/scorecard/${state.data[0].id}`} className="text-sm font-semibold">Open full</Link> : undefined}>
            <div className="block border border-line rounded-xl p-3 bg-bg">
              <div className="flex justify-between items-center pb-2 mb-2" style={{ borderBottom: "2px solid var(--color-navy-800)" }}>
                <span className="brand-mark" style={{ width: 26, height: 26 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {t?.logoPath ? <img src={`/api/files/${t.logoPath}`} alt="" /> : <Stethoscope className="w-3.5 h-3.5" />}
                </span>
                <b className="text-xs text-ink">NEET MODEL EXAMINATION · Score Card</b>
              </div>
              <div className="grid gap-1">
                <div style={{ height: 8, background: "#dfe5f0", borderRadius: 3 }} />
                <div style={{ height: 8, background: "#dfe5f0", borderRadius: 3, width: "80%" }} />
                <div style={{ height: 22, background: "var(--color-navy-800)", borderRadius: 3, marginTop: 6 }} />
                <div style={{ height: 8, background: "#dfe5f0", borderRadius: 3 }} />
                <div style={{ height: 8, background: "#dfe5f0", borderRadius: 3, width: "60%" }} />
              </div>
            </div>
            {t && (
              <dl className="kv text-sm mt-4" style={{ gridTemplateColumns: "120px 1fr" }}>
                <dt>Paper</dt>
                <dd>A4 portrait</dd>
                <dt>QR target</dt>
                <dd>/verify?sc=…</dd>
                <dt>Signatory</dt>
                <dd>
                  {t.signatoryTitle}
                  {t.signatoryName ? ` · ${t.signatoryName}` : ""}
                </dd>
                <dt>Watermark</dt>
                <dd>{t.watermark || "—"}</dd>
                <dt>Percentile</dt>
                <dd>{t.showPercentile ? "Shown" : "Hidden"}</dd>
                <dt>Category rank</dt>
                <dd>{t.showCategoryRank ? "Shown" : "Hidden"}</dd>
              </dl>
            )}
          </Card>
        </div>
      </div>
      {tplOpen && t && (
        <Modal open onClose={() => setTplOpen(false)} title="Scorecard template">
          <ScorecardTemplateForm
            value={t}
            onSaved={(v) => {
              template.setData(() => v);
              setTplOpen(false);
            }}
          />
        </Modal>
      )}
    </AppShell>
  );
}
