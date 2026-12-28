"use client";

import { Award, Download, Percent, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { Ring } from "@/components/charts";
import { useApi } from "@/hooks/use-api";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { isAddedSubject } from "@/lib/subjects";
import { Async, Card, EmptyState, PageHead, Pill, Progress, Select, StatCard } from "@/components/ui";

interface SubjectScore {
  name?: string;
  score: number | null;
  max: number;
  attempted?: number;
  correct?: number;
  incorrect?: number;
  positive?: number;
  negative?: number;
}
interface Res {
  totalScore: number;
  maxScore: number;
  percentage: number | null;
  percentile: number | null;
  qualified: boolean;
  overallRank: number | null;
  overallTotal: number | null;
  batchRank: number | null;
  batchTotal: number | null;
  categoryRank: number | null;
  category: string | null;
  attempted: number;
  correct: number;
  incorrect: number;
  subjectScores: Record<string, SubjectScore>;
}
interface Item {
  resultId: number;
  sessionId: number;
  exam: { title: string; code: string };
  batch: { name: string; code: string };
  heldOn: string | null;
  declaredOn: string | null;
  submittedAt: string | null;
  published: boolean;
  result: Res | null;
}

const ROWS: [string, string, string][] = [
  ["PHY", "Physics", "bg-navy-grad"],
  ["CHE", "Chemistry", "!bg-teal"],
  ["BOT", "Biology (Botany)", "!bg-green"],
  ["ZOO", "Biology (Zoology)", "!bg-violet"],
];

export default function StudentResults() {
  const state = useApi<Item[]>("/api/student/results");
  const params = useSearchParams();
  const router = useRouter();
  const wanted = Number(params.get("result")) || null;

  return (
    <AppShell panel="student" title="Results">
      <Async state={state}>
        {(items) => {
          if (!items.length)
            return (
              <div className="card-x">
                <EmptyState icon={Trophy} title="No results yet" message="Results appear here after you attempt an examination and the examination cell publishes them." />
              </div>
            );
          const published = items.filter((i) => i.published && i.result);
          const current = items.find((i) => i.resultId === wanted && i.published) ?? published[0] ?? null;
          return (
            <>
              <PageHead
                title={current ? current.exam.title : "Results"}
                sub={current ? `${current.batch.name} · Held on ${fmtDate(current.heldOn)}${current.declaredOn ? ` · Result declared on ${fmtDate(current.declaredOn)}` : ""}` : "Your results are not yet published."}
                actions={
                  <div className="flex gap-2 flex-wrap">
                    <Select className="form-select-sm !w-auto" value={current?.resultId ?? ""} onChange={(e) => router.replace(`/student/results?result=${e.target.value}`, { scroll: false })}>
                      {!current && <option value="">Select an examination</option>}
                      {items.map((i) => (
                        <option key={i.resultId} value={i.resultId} disabled={!i.published}>
                          {i.exam.title}
                          {i.published ? "" : " — result not yet published"}
                        </option>
                      ))}
                    </Select>
                    {current && (
                      <Link href={`/scorecard/${current.resultId}`} className="btn btn-navy btn-sm">
                        <Download /> Download scorecard
                      </Link>
                    )}
                  </div>
                }
              />
              {!current || !current.result ? (
                <div className="card-x">
                  <EmptyState
                    title="Result not yet published"
                    message={`Your answers were submitted${items[0].submittedAt ? ` on ${fmtDateTime(items[0].submittedAt)}` : ""}. You will be notified when the result is published.`}
                  />
                </div>
              ) : (
                <ResultDetail r={current.result} />
              )}
            </>
          );
        }}
      </Async>
    </AppShell>
  );
}

function ResultDetail({ r }: { r: Res }) {
  const ss = r.subjectScores ?? {};
  const rows = ROWS.filter(([c]) => ss[c]);
  for (const [c, x] of Object.entries(ss)) if (isAddedSubject(c)) rows.push([c, x.name ?? c, "!bg-gold"]);
  if (!ss.BOT && !ss.ZOO && ss.BIO) rows.push(["BIO", "Biology", "!bg-green"]);
  const sum = (k: keyof SubjectScore) => rows.reduce((s, [c]) => s + Number(ss[c][k] ?? 0), 0);
  return (
    <>
      <div className="grid lg:grid-cols-3 gap-6 mb-6">
        <div className="card-x p-6 text-center h-full">
          <Ring value={r.totalScore} max={r.maxScore} size={180} label={`out of ${r.maxScore}`} />
          <div className="flex justify-center gap-2 mt-4">
            <Pill tone={r.qualified ? "green" : "rose"}>{r.qualified ? "Qualified" : "Not qualified"}</Pill>
            {r.percentage !== null && <Pill tone="navy">{Number(r.percentage).toFixed(2)}%</Pill>}
          </div>
        </div>
        <div className="lg:col-span-2 grid sm:grid-cols-2 gap-4">
          <StatCard
            icon={Trophy}
            tone="violet"
            label="Overall rank"
            value={
              <>
                {r.overallRank ?? "—"} {r.overallTotal ? <small className="text-base text-ink-3">/ {r.overallTotal}</small> : null}
              </>
            }
          />
          <StatCard
            icon={Users}
            tone="navy"
            label="Batch rank"
            value={
              <>
                {r.batchRank ?? "—"} {r.batchTotal ? <small className="text-base text-ink-3">/ {r.batchTotal}</small> : null}
              </>
            }
          />
          <StatCard icon={Award} tone="teal" label={`Category rank${r.category ? ` (${r.category})` : ""}`} value={r.categoryRank ?? "—"} />
          <StatCard icon={Percent} tone="gold" label="Overall percentile" value={r.percentile !== null ? Number(r.percentile).toFixed(2) : "—"} />
        </div>
      </div>

      <Card title="Subject-wise performance" noBody>
        <div className="table-wrap">
          <table className="table-x">
            <thead>
              <tr>
                <th>Subject</th>
                <th className="!text-center">Attempted</th>
                <th className="!text-center">Correct</th>
                <th className="!text-center">Incorrect</th>
                <th className="!text-center">+ Marks</th>
                <th className="!text-center">− Marks</th>
                <th className="!text-center">Score</th>
                <th style={{ width: "20%" }}>Performance</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([c, name, bar]) => {
                const x = ss[c];
                return (
                  <tr key={c}>
                    <td className="t-strong">{name}</td>
                    <td className="text-center">{x.attempted ?? "—"}</td>
                    <td className="text-center">{x.correct ?? "—"}</td>
                    <td className="text-center">{x.incorrect ?? "—"}</td>
                    <td className="text-center text-green">{x.positive !== undefined ? `+${x.positive}` : "—"}</td>
                    <td className="text-center text-rose">{x.negative !== undefined ? `−${x.negative}` : "—"}</td>
                    <td className="text-center t-strong">
                      {x.score ?? "—"} / {x.max}
                    </td>
                    <td>
                      <Progress value={x.max ? ((x.score ?? 0) / x.max) * 100 : 0} barClass={bar} height={8} />
                    </td>
                  </tr>
                );
              })}
              <tr className="font-bold">
                <td className="t-strong">Total</td>
                <td className="text-center t-strong">{r.attempted}</td>
                <td className="text-center t-strong">{r.correct}</td>
                <td className="text-center t-strong">{r.incorrect}</td>
                <td className="text-center text-green">+{sum("positive")}</td>
                <td className="text-center text-rose">−{sum("negative")}</td>
                <td className="text-center t-strong">
                  {r.totalScore} / {r.maxScore}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
