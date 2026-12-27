"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Inbox, RefreshCw, Search, Upload, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { avatarColor, initials } from "@/lib/format";
import type { ApiClientError } from "@/lib/client";

export { Modal, Drawer } from "./modal";
export { Menu, type MenuItem } from "./menu";

export type Tone = "navy" | "teal" | "green" | "gold" | "rose" | "violet" | "gray";

/* ----------------------------------------------------------- primitives */
export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`spinner ${className}`} aria-hidden />;
}

export function Pill({ tone = "gray", dot, live, children, className = "" }: { tone?: Tone; dot?: boolean; live?: boolean; children: ReactNode; className?: string }) {
  return <span className={`pill ${live ? "pill-live" : `pill-${tone}`} ${dot ? "pill-dot" : ""} ${className}`}>{children}</span>;
}

export function Avatar({ name, src, color, size = "", className = "" }: { name: string; src?: string | null; color?: string | null; size?: "" | "sm" | "lg" | "xl"; className?: string }) {
  const cls = `avatar ${size ? `avatar-${size}` : ""} ${className}`;
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt={name} className={cls} />;
  return (
    <span className={cls} style={{ background: color || avatarColor(name) }}>
      {initials(name)}
    </span>
  );
}

export function UserCell({ name, sub, src, color }: { name: string; sub?: ReactNode; src?: string | null; color?: string | null }) {
  return (
    <div className="user-cell">
      <Avatar name={name} src={src} color={color} />
      <div className="min-w-0">
        <div className="t-strong truncate">{name}</div>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

/** The TESTIFY logo. A logo uploaded in Settings replaces it (shown with the institution name). */
export function Brand({ light, sub = "Learn. Practice. Achieve.", name = "TESTIFY", logoUrl, href = "/" }: { light?: boolean; sub?: string; name?: string; logoUrl?: string | null; href?: string }) {
  if (!logoUrl) {
    return (
      // The artwork has navy letters, so on dark backgrounds it sits on a white plate.
      <Link href={href} className={`brand-logo ${light ? "on-dark" : ""}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/testify-logo.png" alt={name} width={520} height={373} />
      </Link>
    );
  }
  return (
    <Link href={href} className="brand" style={light ? { color: "#fff" } : undefined}>
      <span className="brand-mark">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="" />
      </span>
      <span>
        {name}
        <small>{sub}</small>
      </span>
    </Link>
  );
}

/* ---------------------------------------------------------------- cards */
export function Card({ title, actions, children, className = "", bodyClass = "card-x-body", noBody }: { title?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string; bodyClass?: string; noBody?: boolean }) {
  return (
    <div className={`card-x ${className}`}>
      {(title || actions) && (
        <div className="card-x-head">
          {typeof title === "string" ? <h5>{title}</h5> : title}
          {actions && <div className="toolbar">{actions}</div>}
        </div>
      )}
      {noBody ? children : <div className={bodyClass}>{children}</div>}
    </div>
  );
}

export function StatCard({ icon: Icon, tone = "navy", label, value, delta, deltaTone }: { icon: LucideIcon; tone?: Tone; label: string; value: ReactNode; delta?: ReactNode; deltaTone?: "up" | "down" | "muted" }) {
  return (
    <div className="card-x stat">
      <div className={`ico ico-${tone}`}>
        <Icon />
      </div>
      <div className="min-w-0">
        <div className="lbl">{label}</div>
        <div className="val">{value}</div>
        {delta && <div className={`delta ${deltaTone === "down" ? "text-rose" : deltaTone === "muted" ? "text-ink-3" : "text-green"}`}>{delta}</div>}
      </div>
    </div>
  );
}

export function PageHead({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h4>{title}</h4>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="toolbar">{actions}</div>}
    </div>
  );
}

export function Progress({ value, className = "", barClass = "", height }: { value: number; className?: string; barClass?: string; height?: number }) {
  return (
    <div className={`progress ${className}`} style={height ? { height } : undefined}>
      <div className={`progress-bar ${barClass}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* --------------------------------------------------------------- states */
export function EmptyState({ icon: Icon = Inbox, title = "Nothing here yet", message, action }: { icon?: LucideIcon; title?: string; message?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <Icon />
      <div className="font-semibold text-ink-2">{title}</div>
      {message && <div className="text-[0.85rem] mt-1">{message}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function LoadingBlock({ label = "Loading…", className = "" }: { label?: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-2 py-12 text-ink-3 text-sm ${className}`}>
      <Spinner /> {label}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: ApiClientError | Error | null; onRetry?: () => void }) {
  return (
    <div className="empty">
      <CircleAlert className="!text-rose/60" />
      <div className="font-semibold text-ink-2">Could not load this</div>
      <div className="text-[0.85rem] mt-1">{error?.message ?? "Something went wrong."}</div>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={onRetry}>
          <RefreshCw /> Try again
        </button>
      )}
    </div>
  );
}

/** Renders loading / error / content for a useApi result. */
export function Async<T>({ state, children, loading }: { state: { data: T | undefined; error: ApiClientError | null; loading: boolean; refetch?: () => void }; children: (data: T) => ReactNode; loading?: ReactNode }) {
  if (state.data === undefined && state.loading) return <>{loading ?? <LoadingBlock />}</>;
  if (state.data === undefined && state.error) return <ErrorState error={state.error} onRetry={state.refetch} />;
  if (state.data === undefined) return null;
  return <>{children(state.data)}</>;
}

/* ---------------------------------------------------------------- forms */
export function Field({ label, required, error, hint, children, className = "" }: { label?: ReactNode; required?: boolean; error?: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      {label && (
        <label className="form-label">
          {label} {required && <span className="req">*</span>}
        </label>
      )}
      {children}
      {error ? <div className="invalid-feedback">{error}</div> : hint ? <div className="form-text">{hint}</div> : null}
    </div>
  );
}

export function Input({ invalid, className = "", ...p }: InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  return <input className={`form-control ${invalid ? "is-invalid" : ""} ${className}`} {...p} />;
}

export function Select({ invalid, className = "", children, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select className={`form-select ${invalid ? "is-invalid" : ""} ${className}`} {...p}>
      {children}
    </select>
  );
}

export function Textarea({ invalid, className = "", ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }) {
  return <textarea className={`form-control ${invalid ? "is-invalid" : ""} ${className}`} {...p} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode; disabled?: boolean }) {
  return (
    <label className={`switch ${disabled ? "opacity-60" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      {label && <span>{label}</span>}
    </label>
  );
}

export function Check({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <label className="form-check">
      <input type="checkbox" className="form-check-input" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

export function SearchBox({ value, onChange, placeholder = "Search…", className = "" }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={`search-box ${className}`}>
      <Search />
      <input className="form-control form-control-sm" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} type="search" />
    </div>
  );
}

/** Image picker with client-side type/size checks (server re-validates). */
export function FilePicker({ accept = "image/jpeg,image/png", maxBytes, onFile, label = "Click to upload", hint, preview }: { accept?: string; maxBytes?: number; onFile: (f: File | null, error?: string) => void; label?: ReactNode; hint?: ReactNode; preview?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const pick = (f: File | undefined) => {
    if (!f) return;
    const types = accept.split(",").map((t) => t.trim());
    if (!types.some((t) => (t.endsWith("/*") ? f.type.startsWith(t.slice(0, -1)) : f.type === t || f.name.toLowerCase().endsWith(t)))) {
      onFile(null, "This file type is not allowed.");
      return;
    }
    if (maxBytes && f.size > maxBytes) {
      onFile(null, `File is too large (max ${Math.round(maxBytes / 1024)} KB).`);
      return;
    }
    onFile(f);
  };
  return (
    <div
      className={`upload-box ${drag ? "drag" : ""}`}
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        pick(e.dataTransfer.files[0]);
      }}
      role="button"
      tabIndex={0}
    >
      {preview ?? <Upload className="mx-auto mb-2 text-navy-500 w-6 h-6" />}
      <div className="font-semibold text-ink-2 text-sm mt-2">{label}</div>
      {hint && <div className="text-ink-3 text-xs mt-1">{hint}</div>}
      <input
        ref={ref}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* ----------------------------------------------------------- navigation */
export function Tabs<K extends string>({ tabs, value, onChange, className = "" }: { tabs: { key: K; label: ReactNode; count?: number; icon?: LucideIcon }[]; value: K; onChange: (k: K) => void; className?: string }) {
  return (
    <div className={`nav-tabs-x ${className}`} role="tablist">
      {tabs.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} className={value === t.key ? "active" : ""} onClick={() => onChange(t.key)}>
          {t.icon && <t.icon className="w-4 h-4" />}
          {t.label}
          {t.count !== undefined && <span className="count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, totalPages, total, pageSize, onPage }: { page: number; totalPages: number; total: number; pageSize: number; onPage: (p: number) => void }) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const pages: (number | "…")[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - page) <= 1) pages.push(p);
    else if (pages[pages.length - 1] !== "…") pages.push("…");
  }
  return (
    <div className="flex items-center justify-between flex-wrap gap-3 px-5 py-3 border-t border-line text-[0.82rem] text-ink-3">
      <span>
        Showing {from}–{to} of {total.toLocaleString("en-IN")}
      </span>
      <div className="pager">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="w-4 h-4" />
        </button>
        {pages.map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1">
              …
            </span>
          ) : (
            <button type="button" key={p} className={p === page ? "active" : ""} onClick={() => onPage(p)}>
              {p}
            </button>
          )
        )}
        <button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/** Sortable column header. */
export function SortTh({ label, field, sort, order, onSort, className = "" }: { label: ReactNode; field: string; sort?: string; order: "asc" | "desc"; onSort: (f: string) => void; className?: string }) {
  const active = sort === field;
  return (
    <th className={`sortable ${className}`} onClick={() => onSort(field)} aria-sort={active ? (order === "asc" ? "ascending" : "descending") : "none"}>
      {label} {active ? (order === "asc" ? "▲" : "▼") : <span className="opacity-30">↕</span>}
    </th>
  );
}

/* --------------------------------------------------------- domain pills */
const STATUS_TONE: Record<string, Tone> = {
  // payments
  captured: "green", paid: "green", created: "gray", pending: "gold", failed: "rose", refunded: "violet",
  // users
  active: "green", inactive: "gray", blocked: "rose",
  // registrations
  approved: "green", rejected: "rose", awaiting: "gold",
  // sessions/batches
  draft: "gray", scheduled: "navy", live: "rose", stopped: "gold", ended: "teal", completed: "teal", upcoming: "navy", open: "green", closed: "gray",
  // results
  not_ready: "gray", published: "violet",
  // questions
  archived: "gray",
  // emails
  sent: "green", delivered: "green", queued: "gold", bounced: "rose", skipped: "gray",
  easy: "green", medium: "gold", hard: "rose",
};

const LABELS: Record<string, string> = { captured: "Paid", created: "Created", not_ready: "Not ready", ended: "Ended" };

export function StatusPill({ status, label, dot = true }: { status: string | null | undefined; label?: string; dot?: boolean }) {
  const s = (status ?? "").toLowerCase();
  if (s === "live") return <Pill live>{label ?? "LIVE"}</Pill>;
  const text = label ?? LABELS[s] ?? (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "—");
  return (
    <Pill tone={STATUS_TONE[s] ?? "gray"} dot={dot}>
      {text}
    </Pill>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div className="alert alert-error mb-3">
      <CircleAlert /> <span>{message}</span>
    </div>
  );
}
