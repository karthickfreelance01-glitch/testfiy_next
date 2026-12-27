"use client";

import { useApi } from "@/hooks/use-api";
import { Select } from "@/components/ui";

export interface AudienceCounts {
  all: number;
  paid: number;
  pending: number;
  batches: { id: number; code: string; name: string; count: number }[];
}
export type Audience = { audience: "all" | "paid" | "pending" | "batch"; batchId: number | null };

/** One select for "All students / Batch X / Paid / Pending payment", with recipient counts. */
export function AudienceSelect({ value, onChange, invalid }: { value: Audience; onChange: (a: Audience) => void; invalid?: boolean }) {
  const counts = useApi<AudienceCounts>("/api/admin/notifications");
  const c = counts.data;
  const v = value.audience === "batch" ? `batch:${value.batchId ?? ""}` : value.audience;
  return (
    <Select
      value={v}
      invalid={invalid}
      onChange={(e) => {
        const x = e.target.value;
        if (x.startsWith("batch:")) onChange({ audience: "batch", batchId: Number(x.slice(6)) || null });
        else onChange({ audience: x as Audience["audience"], batchId: null });
      }}
    >
      <option value="all">All students{c ? ` (${c.all})` : ""}</option>
      {c?.batches.map((b) => (
        <option key={b.id} value={`batch:${b.id}`}>
          {b.name} ({b.count})
        </option>
      ))}
      <option value="paid">Students with confirmed payment{c ? ` (${c.paid})` : ""}</option>
      <option value="pending">Students with pending payment{c ? ` (${c.pending})` : ""}</option>
    </Select>
  );
}
