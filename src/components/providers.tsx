"use client";

import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { isAdminRole, type Permission, type Role } from "@/lib/permissions";
import { http } from "@/lib/client";
import type { SessionUser } from "@/services/auth.service";
import { Modal } from "./ui/modal";

/* ------------------------------------------------------------------ toast */
type ToastKind = "success" | "error" | "warn" | "info";
interface ToastItem { id: number; kind: ToastKind; title: string; message?: string }
interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  warn: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
}
const ToastCtx = createContext<ToastApi | null>(null);

const TOAST_ICON = { success: CircleCheck, error: CircleAlert, warn: TriangleAlert, info: Info };
const TOAST_COLOR = { success: "text-teal", error: "text-rose", warn: "text-gold", info: "text-navy-500" };
const TOAST_CLASS = { success: "", error: "err", warn: "warn", info: "info" };

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (kind: ToastKind, title: string, message?: string) => {
      const id = ++seq.current;
      setItems((l) => [...l.slice(-3), { id, kind, title, message }]);
      setTimeout(() => dismiss(id), kind === "error" ? 6000 : 4000);
    },
    [dismiss]
  );
  const api = useMemo<ToastApi>(
    () => ({
      success: (t, m) => push("success", t, m),
      error: (t, m) => push("error", t, m),
      warn: (t, m) => push("warn", t, m),
      info: (t, m) => push("info", t, m),
    }),
    [push]
  );
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="toast-x no-print" role="status" aria-live="polite">
        {items.map((t) => {
          const Icon = TOAST_ICON[t.kind];
          return (
            <div key={t.id} className={`t ${TOAST_CLASS[t.kind]}`}>
              <Icon className={TOAST_COLOR[t.kind]} />
              <div className="flex-1">
                <div className="font-semibold text-ink">{t.title}</div>
                {t.message && <div className="text-ink-3 text-[0.8rem] mt-0.5">{t.message}</div>}
              </div>
              <button type="button" className="text-ink-3 hover:text-ink" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                <X className="!w-4 !h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast outside provider");
  return ctx;
}

/* ---------------------------------------------------------------- confirm */
export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  tone?: "navy" | "rose" | "teal" | "gold";
  /** Requires ticking a checkbox with this label before confirming. */
  acknowledge?: string;
}
type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const ConfirmCtx = createContext<ConfirmFn | null>(null);

function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const [ack, setAck] = useState(false);
  const confirm = useCallback<ConfirmFn>(
    (o) =>
      new Promise<boolean>((resolve) => {
        setAck(false);
        setState({ ...o, resolve });
      }),
    []
  );
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const toneClass = { navy: "btn-navy", rose: "btn-rose", teal: "btn-teal", gold: "btn-gold" }[state?.tone ?? "navy"];
  return (
    <ConfirmCtx.Provider value={confirm}>
      {children}
      <Modal
        open={!!state}
        onClose={() => close(false)}
        title={state?.title ?? ""}
        size="sm"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => close(false)}>
              {state?.cancelText ?? "Cancel"}
            </button>
            <button type="button" className={`btn ${toneClass}`} disabled={!!state?.acknowledge && !ack} onClick={() => close(true)} autoFocus>
              {state?.confirmText ?? "Confirm"}
            </button>
          </>
        }
      >
        {state?.message && <div className="text-ink-2 text-[0.92rem]">{state.message}</div>}
        {state?.acknowledge && (
          <label className="form-check mt-3">
            <input type="checkbox" className="form-check-input" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            <span>{state.acknowledge}</span>
          </label>
        )}
      </Modal>
    </ConfirmCtx.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmCtx);
  if (!ctx) throw new Error("useConfirm outside provider");
  return ctx;
}

/* ------------------------------------------------------------------- auth */
interface MeResponse { user: SessionUser | null; permissions?: Permission[]; home?: string }
interface AuthApi {
  user: SessionUser | null;
  permissions: Permission[];
  home: string;
  loading: boolean;
  can: (p: Permission) => boolean;
  refresh: () => Promise<SessionUser | null>;
  logout: (all?: boolean) => Promise<void>;
}
const AuthCtx = createContext<AuthApi | null>(null);

function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [me, setMe] = useState<MeResponse>({ user: null });
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      const r = await http.get<MeResponse>("/api/auth/me");
      setMe(r);
      return r.user;
    } catch {
      setMe({ user: null });
      return null;
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const logout = useCallback(
    async (all = false) => {
      try {
        await http.post(`/api/auth/logout${all ? "?all=1" : ""}`);
      } finally {
        setMe({ user: null });
        router.replace(isAdminRole(me.user?.role) ? "/admin" : "/student");
        router.refresh();
      }
    },
    [router, me.user?.role]
  );
  const value = useMemo<AuthApi>(
    () => ({
      user: me.user,
      permissions: me.permissions ?? [],
      home: me.home ?? "/",
      loading,
      can: (p) => (me.permissions ?? []).includes(p),
      refresh,
      logout,
    }),
    [me, loading, refresh, logout]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}

export type { Role, SessionUser };

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AuthProvider>{children}</AuthProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
