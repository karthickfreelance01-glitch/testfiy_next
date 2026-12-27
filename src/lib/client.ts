"use client";

/** Browser-side API client for the `{ success, data, meta } | { success:false, error }` envelope. */

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
  }
  /** Field errors from zod validation, keyed by field path. */
  get fields(): Record<string, string> {
    return this.details && typeof this.details === "object" ? (this.details as Record<string, string>) : {};
  }
}

export interface Envelope<T> {
  data: T;
  meta?: PageMeta & Record<string, unknown>;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Any JSON-serialisable object (interfaces included) or multipart FormData. */
type Body = object | undefined;

async function request<T>(url: string, method: string, body?: Body): Promise<Envelope<T>> {
  const init: RequestInit = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiClientError(0, "NETWORK", "Network error — check your connection and try again.");
  }
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.success === false) {
    const e = json?.error;
    throw new ApiClientError(res.status, e?.code ?? "ERROR", e?.message ?? `Request failed (${res.status}).`, e?.details);
  }
  return { data: json.data as T, meta: json.meta };
}

export const http = {
  get: <T>(url: string) => request<T>(url, "GET").then((r) => r.data),
  page: <T>(url: string) => request<T[]>(url, "GET"),
  post: <T>(url: string, body?: Body) => request<T>(url, "POST", body ?? {}).then((r) => r.data),
  put: <T>(url: string, body?: Body) => request<T>(url, "PUT", body ?? {}).then((r) => r.data),
  patch: <T>(url: string, body?: Body) => request<T>(url, "PATCH", body ?? {}).then((r) => r.data),
  del: <T>(url: string) => request<T>(url, "DELETE").then((r) => r.data),
};

/** Multipart body: JSON fields in "data", files alongside. */
export function formBody(data: unknown, files: Record<string, File | null | undefined> = {}, extra: Record<string, string> = {}) {
  const fd = new FormData();
  fd.append("data", JSON.stringify(data));
  for (const [k, f] of Object.entries(files)) if (f) fd.append(k, f);
  for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  return fd;
}

/** Build a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

/** Download a file endpoint (CSV exports) while keeping API error messages. */
export async function download(url: string) {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) {
    const json = await res.json().catch(() => null);
    throw new ApiClientError(res.status, json?.error?.code ?? "ERROR", json?.error?.message ?? "Download failed.");
  }
  const blob = await res.blob();
  const cd = res.headers.get("content-disposition") ?? "";
  const name = /filename="?([^"]+)"?/.exec(cd)?.[1] ?? "download.csv";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
