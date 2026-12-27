"use client";

import { useState } from "react";
import { useApi, useDebounced } from "@/hooks/use-api";
import { qs } from "@/lib/client";
import { SearchBox, Spinner } from "@/components/ui";

interface Row {
  id: number;
  regNo: string;
  name: string;
  batch: { code: string } | null;
}

/** Searchable checklist of students (first 50 matches) with the selection kept across searches. */
export function StudentPicker({ value, onChange, known = [] }: { value: number[]; onChange: (ids: number[]) => void; known?: { id: number; regNo: string; name: string }[] }) {
  const [q, setQ] = useState("");
  const dq = useDebounced(q);
  const state = useApi<Row[]>(`/api/admin/students${qs({ q: dq, pageSize: 50, sort: "name", order: "asc" })}`);
  const rows = state.data ?? [];
  const selectedKnown = known.filter((k) => value.includes(k.id) && !rows.some((r) => r.id === k.id));
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="border border-line rounded-xl">
      <div className="p-2 border-b border-line flex items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search students…" className="flex-1" />
        <small className="text-ink-3 whitespace-nowrap">{value.length} selected</small>
      </div>
      <div className="max-h-52 overflow-y-auto p-2 text-sm">
        {state.loading && !rows.length && (
          <div className="p-3 text-center">
            <Spinner />
          </div>
        )}
        {[...selectedKnown.map((k) => ({ ...k, batch: null })), ...rows].map((r) => (
          <label key={r.id} className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-bg cursor-pointer">
            <input type="checkbox" className="form-check-input" checked={value.includes(r.id)} onChange={() => toggle(r.id)} />
            <span className="flex-1">
              {r.name} <span className="text-ink-3">— {r.regNo}</span>
            </span>
            {r.batch && <small className="text-ink-3">{r.batch.code}</small>}
          </label>
        ))}
        {!state.loading && !rows.length && !selectedKnown.length && <p className="text-ink-3 p-2">No students match.</p>}
      </div>
    </div>
  );
}
