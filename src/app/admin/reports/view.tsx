"use client";

import { ClipboardList, FileSpreadsheet, FileText, FileQuestionMark, Microscope, ScrollText, Users, Wallet, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { BarChart, DoughnutChart, PALETTE } from "@/components/charts";
import { useApi } from "@/hooks/use-api";
import { useAdminOptions } from "@/hooks/use-options";
import { download, qs } from "@/lib/client";
import { useToast } from "@/components/providers";
import { Async, Card, EmptyState, Input, PageHead, Select, Spinner } from "@/components/ui";

type ReportType = "students" | "revenue" | "results" | "subjects" | "questions" | "audit";
const REPORTS: { type: ReportType; title: string; text: string; icon: LucideIcon; tone: string; needs?: "session" | "exam" }[] = [
  { type: "students", title: "Student register", text: "All students with batch, category and payment status", icon: Users, tone: "ico-navy" },
  { type: "revenue", title: "Revenue & GST report", text: "Day-wise collections, refunds and GST split", icon: Wallet, tone: "ico-teal" },
  { type: "results", title: "Examination result sheet", text: "Rank list with subject-wise marks for any exam or batch", icon: ClipboardList, tone: "ico-violet", needs: "session" },
  { type: "subjects", title: "Subject analysis", text: "Average, highest and accuracy by subject and topic", icon: Microscope, tone: "ico-green", needs: "exam" },
  { type: "questions", title: "Question difficulty analysis", text: "Percentage of students answering each question correctly", icon: FileQuestionMark, tone: "ico-gold", needs: "exam" },
  { type: "audit", title: "Exam audit log", text: "Start / stop / end events, disconnections and warnings", icon: ScrollText, tone: "ico-rose" },
];

interface Charts {
  daily: { day: string; label: string; total: number }[];
  categories: { category: string; count: number }[];
}

export default function ReportsView() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const charts = useApi<Charts>(`/api/admin/reports${qs({ from, to })}`);
  const options = useAdminOptions();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});

  const params = (r: (typeof REPORTS)[number]) => ({ from, to, sessionId: r.needs === "session" ? picks[r.type] : undefined, examId: r.needs === "exam" ? picks[r.type] : undefined });
  const ready = (r: (typeof REPORTS)[number]) => r.needs !== "session" || !!picks[r.type];

  const excel = async (r: (typeof REPORTS)[number]) => {
    setBusy(r.type);
    try {
      await download(`/api/admin/reports/${r.type}${qs({ format: "csv", ...params(r) })}`);
      toast.success(`${r.title} exported`, "Opens in Excel.");
    } catch (e) {
      toast.error("Export failed", (e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const pdf = (r: (typeof REPORTS)[number]) => window.open(`/admin/reports/print${qs({ type: r.type, ...params(r) })}`, "_blank", "noopener");

  const ended = (options.data?.sessions ?? []).filter((s) => s.status === "ended");
  return (
    <AppShell panel="admin" title="Reports">
      <PageHead
        title="Reports"
        sub="Download operational, financial and academic reports."
        actions={
          <div className="flex gap-2 items-center">
            <Input type="date" className="form-control-sm !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            <span className="text-ink-3 text-sm">to</span>
            <Input type="date" className="form-control-sm !w-auto" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
          </div>
        }
      />
      <Async state={charts}>
        {(c) => (
          <div className="grid xl:grid-cols-3 gap-6 mb-6">
            <Card className="xl:col-span-2" title="Daily collections (₹)">
              {c.daily.length ? <BarChart labels={c.daily.map((d) => d.label)} datasets={[{ label: "Collected", data: c.daily.map((d) => d.total), color: PALETTE.teal }]} money height={260} /> : <EmptyState title="No collections" message="No payments in this period." />}
            </Card>
            <Card title="Students by category">
              {c.categories.length ? <DoughnutChart labels={c.categories.map((x) => x.category)} data={c.categories.map((x) => x.count)} height={260} /> : <EmptyState title="No students" />}
            </Card>
          </div>
        )}
      </Async>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
        {REPORTS.map((r) => (
          <div key={r.type} className="feature card-hover flex flex-col">
            <div className={`fi ${r.tone}`}>
              <r.icon />
            </div>
            <h5>{r.title}</h5>
            <p className="mb-3 flex-1">{r.text}</p>
            {r.needs && (
              <Select className="form-select-sm mb-3" value={picks[r.type] ?? ""} onChange={(e) => setPicks({ ...picks, [r.type]: e.target.value })}>
                <option value="">{r.needs === "session" ? "Choose examination & batch…" : "All examinations"}</option>
                {r.needs === "session"
                  ? ended.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.exam?.title} · {s.batch?.name}
                      </option>
                    ))
                  : options.data?.exams.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.title}
                      </option>
                    ))}
              </Select>
            )}
            <div className="flex gap-2">
              <button type="button" className="btn btn-light-navy btn-sm" disabled={!ready(r) || busy === r.type} onClick={() => void excel(r)}>
                {busy === r.type ? <Spinner /> : <FileSpreadsheet />} Excel
              </button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={!ready(r)} onClick={() => pdf(r)}>
                <FileText /> PDF
              </button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
