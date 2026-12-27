"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiClientError, http, type PageMeta } from "@/lib/client";

interface State<T> {
  data: T | undefined;
  error: ApiClientError | null;
  loading: boolean;
}

/**
 * GET a JSON endpoint. Pass `null` to skip. `pollMs` re-fetches quietly
 * (no loading flicker) — used by the live control centre and exam hall.
 */
export function useApi<T>(url: string | null, opts: { pollMs?: number } = {}) {
  const [state, setState] = useState<State<T>>({ data: undefined, error: null, loading: !!url });
  const current = useRef(url);
  current.current = url;

  const load = useCallback(
    async (quiet = false) => {
      if (!url) return;
      if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const data = await http.get<T>(url);
        if (current.current === url) setState({ data, error: null, loading: false });
      } catch (e) {
        if (current.current === url) setState((s) => ({ data: quiet ? s.data : undefined, error: e as ApiClientError, loading: false }));
      }
    },
    [url]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!opts.pollMs || !url) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, opts.pollMs);
    return () => clearInterval(t);
  }, [opts.pollMs, url, load]);

  const setData = useCallback((fn: (d: T | undefined) => T | undefined) => setState((s) => ({ ...s, data: fn(s.data) })), []);

  return { ...state, reload: () => load(true), refetch: () => load(false), setData };
}

/** Paginated GET: returns rows plus meta (page, total, extra stats). */
export function usePaged<T, M = Record<string, unknown>>(url: string | null) {
  const [state, setState] = useState<{ rows: T[]; meta: (PageMeta & M) | null; error: ApiClientError | null; loading: boolean }>({
    rows: [],
    meta: null,
    error: null,
    loading: !!url,
  });
  const current = useRef(url);
  current.current = url;

  const load = useCallback(
    async (quiet = false) => {
      if (!url) return;
      if (!quiet) setState((s) => ({ ...s, loading: true, error: null }));
      try {
        const r = await http.page<T>(url);
        if (current.current === url) setState({ rows: r.data, meta: (r.meta ?? null) as (PageMeta & M) | null, error: null, loading: false });
      } catch (e) {
        if (current.current === url) setState((s) => ({ ...s, error: e as ApiClientError, loading: false }));
      }
    },
    [url]
  );

  useEffect(() => {
    void load();
  }, [load]);

  return { ...state, reload: () => load(true) };
}

/** Debounced value for search boxes. */
export function useDebounced<T>(value: T, ms = 350): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Run an async action with a busy flag; returns [run, busy]. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async <R,>(key: string, fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(key);
    try {
      return await fn();
    } finally {
      setBusy(null);
    }
  }, []);
  return { run, busy };
}

/** Ticking "now" for countdowns. */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
