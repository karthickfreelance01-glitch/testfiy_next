"use client";

import { Select } from "@/components/ui";

export interface SessionOption {
  id: number;
  status: string;
  resultStatus?: string;
  label?: string;
  exam: { id: number | string; code: string; title: string } | null;
  batch: { id: number; code: string; name: string } | null;
}

/** Examination + batch pickers over a list of sessions (one session = exam × batch). */
export function SessionPicker({ sessions, value, onChange, className = "" }: { sessions: SessionOption[]; value: number | null; onChange: (id: number) => void; className?: string }) {
  const current = sessions.find((s) => s.id === value) ?? null;
  const exams = [...new Map(sessions.filter((s) => s.exam).map((s) => [s.exam!.id, s.exam!])).values()];
  const batchesForExam = sessions.filter((s) => s.exam?.id === current?.exam?.id);
  return (
    <div className={`flex gap-2 flex-wrap ${className}`}>
      <Select
        className="!w-auto"
        aria-label="Examination"
        value={current?.exam?.id ?? ""}
        onChange={(e) => {
          const first = sessions.find((s) => String(s.exam?.id) === e.target.value);
          if (first) onChange(first.id);
        }}
      >
        {!current && <option value="">Select examination</option>}
        {exams.map((x) => (
          <option key={x.id} value={x.id}>
            {x.title}
          </option>
        ))}
      </Select>
      <Select className="!w-auto" aria-label="Batch" value={current?.id ?? ""} onChange={(e) => onChange(Number(e.target.value))} disabled={!current}>
        {batchesForExam.map((s) => (
          <option key={s.id} value={s.id}>
            {s.batch?.name} ({s.batch?.code}){s.status === "live" ? " · LIVE" : s.status === "stopped" ? " · STOPPED" : ""}
          </option>
        ))}
      </Select>
    </div>
  );
}
