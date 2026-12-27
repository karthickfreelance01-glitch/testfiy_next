"use client";

import { useMemo, useState } from "react";
import { qs } from "@/lib/client";
import { useDebounced } from "./use-api";

type FilterValue = string | number | boolean | null | undefined;

/**
 * Search + filters + sort + pagination state for an admin list, producing the
 * API URL. Any change other than paging resets to page 1.
 */
export function useListQuery<F extends Record<string, FilterValue>>(base: string, initial: F, opts: { sort?: string; order?: "asc" | "desc"; pageSize?: number } = {}) {
  const [page, setPage] = useState(1);
  const [q, setQRaw] = useState("");
  const [filters, setFilters] = useState<F>(initial);
  const [sort, setSort] = useState<string | undefined>(opts.sort);
  const [order, setOrder] = useState<"asc" | "desc">(opts.order ?? "desc");
  const dq = useDebounced(q);

  const url = useMemo(
    () => `${base}${qs({ page, pageSize: opts.pageSize, q: dq, sort, order: sort ? order : undefined, ...filters })}`,
    [base, page, opts.pageSize, dq, sort, order, filters]
  );

  return {
    url,
    page,
    setPage,
    q,
    setQ: (v: string) => {
      setQRaw(v);
      setPage(1);
    },
    filters,
    setFilter: <K extends keyof F>(k: K, v: F[K]) => {
      setFilters((f) => ({ ...f, [k]: v }));
      setPage(1);
    },
    resetFilters: () => {
      setFilters(initial);
      setQRaw("");
      setPage(1);
    },
    sort,
    order,
    onSort: (field: string) => {
      if (sort === field) setOrder((o) => (o === "asc" ? "desc" : "asc"));
      else {
        setSort(field);
        setOrder("asc");
      }
      setPage(1);
    },
    /** Same query without paging, for CSV export links. */
    exportQuery: qs({ q: dq, sort, order: sort ? order : undefined, ...filters }),
  };
}
