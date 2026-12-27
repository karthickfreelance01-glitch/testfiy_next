"use client";

import { Printer } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useApi } from "@/hooks/use-api";
import { useInstitution } from "@/components/site";
import { qs } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";
import { Async, Brand } from "@/components/ui";

interface Table {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number | null)[][];
}

/** Printable report (choose "Save as PDF" in the print dialog). */
export default function ReportPrint() {
  const p = useSearchParams();
  const type = p.get("type") ?? "students";
  const state = useApi<Table>(`/api/admin/reports/${encodeURIComponent(type)}${qs({ format: "json", from: p.get("from"), to: p.get("to"), sessionId: p.get("sessionId"), examId: p.get("examId") })}`);
  const inst = useInstitution();

  useEffect(() => {
    if (!state.data) return;
    document.title = state.data.title;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [state.data]);

  return (
    <div className="bg-white min-h-screen p-6 print:p-0">
      <div className="no-print flex justify-end mb-4">
        <button type="button" className="btn btn-navy btn-sm" onClick={() => window.print()}>
          <Printer /> Print / Save as PDF
        </button>
      </div>
      <Async state={state}>
        {(t) => (
          <div>
            <div className="flex justify-between items-end border-b-2 border-navy-800 pb-3 mb-4">
              <Brand name={inst?.name} sub={inst?.tagline || "Examination Cell"} logoUrl={inst?.logoUrl} href="#" />
              <div className="text-right text-sm">
                <h1 className="font-head font-extrabold text-xl text-navy-800">{t.title}</h1>
                <div className="text-ink-3">{t.subtitle}</div>
                <div className="text-ink-3 text-xs">Generated {fmtDateTime(new Date().toISOString())}</div>
              </div>
            </div>
            {t.rows.length === 0 ? (
              <p className="text-ink-3">No records for this report.</p>
            ) : (
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr>
                    {t.headers.map((h) => (
                      <th key={h} className="text-left bg-navy-50 border border-line px-2 py-1.5 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r, i) => (
                    <tr key={i} className="break-inside-avoid">
                      {r.map((c, k) => (
                        <td key={k} className="border border-line px-2 py-1">
                          {c ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="text-xs text-ink-3 mt-4">
              {inst?.name} · {t.rows.length} rows · System-generated report
            </div>
          </div>
        )}
      </Async>
    </div>
  );
}
