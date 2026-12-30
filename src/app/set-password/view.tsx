"use client";

import { Clock, KeyRound, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useApi, useAction } from "@/hooks/use-api";
import { http, qs, type ApiClientError } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";
import { useAuth, useToast } from "@/components/providers";
import { useInstitution } from "@/components/site";
import { Brand, Field, FormError, Input, LoadingBlock } from "@/components/ui";

interface TokenCtx { type: "activation" | "password_reset"; name: string; email: string; regNo: string | null; expiresAt: string }

export default function SetPasswordView() {
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { refresh } = useAuth();
  const inst = useInstitution();
  const token = params.get("token") ?? "";
  const ctx = useApi<TokenCtx>(token.length >= 20 ? `/api/auth/set-password${qs({ token })}` : null);
  const [f, setF] = useState({ password: "", confirmPassword: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { run, busy } = useAction();
  const reset = ctx.data?.type === "password_reset" || params.get("mode") === "reset";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    await run("save", async () => {
      try {
        const r = await http.post<{ redirect: string; user?: unknown }>("/api/auth/set-password", { token, ...f });
        toast.success(reset ? "Password updated" : "Account activated", r.user ? "Redirecting to your dashboard…" : "You can now log in.");
        await refresh();
        router.replace(r.redirect || "/student");
      } catch (err) {
        const ae = err as ApiClientError;
        setErrors(ae.fields ?? {});
        setFormError(ae.message);
      }
    });
  };

  return (
    <div className="min-h-screen bg-bg flex items-center py-10">
      <div className="w-full mx-auto px-4" style={{ maxWidth: 480 }}>
        <div className="flex justify-center mb-6">
          <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
        </div>
        {!token || ctx.error ? (
          <div className="card-x p-8 text-center">
            <div className="overlay-ico ico-rose" style={{ width: 64, height: 64 }}>
              <ShieldAlert />
            </div>
            <h4 className="font-extrabold text-xl mb-2">Link invalid or expired</h4>
            <p className="text-ink-3 text-sm mb-6">{ctx.error?.message ?? "This link is missing its security token."} Request a new link to continue.</p>
            <Link href="/forgot-password" className="btn btn-navy">
              Send a new link
            </Link>
          </div>
        ) : !ctx.data ? (
          <LoadingBlock />
        ) : (
          <form className="card-x p-6 md:p-12" onSubmit={submit} noValidate>
            <div className="overlay-ico ico-navy" style={{ width: 64, height: 64 }}>
              <KeyRound />
            </div>
            <h4 className="text-center font-extrabold text-xl mb-1">{reset ? "Reset your password" : "Activate your account"}</h4>
            <p className="text-center text-ink-3 text-sm mb-6">
              Set a secure password for <b>{ctx.data.regNo ?? ctx.data.name}</b>
              <br />
              {ctx.data.email}
            </p>
            <FormError message={formError} />
            <Field label="New password" error={errors.password} className="mb-4">
              <Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" invalid={!!errors.password} placeholder="Minimum 8 characters" />
            </Field>
            <Field label="Confirm password" error={errors.confirmPassword} className="mb-6">
              <Input type="password" value={f.confirmPassword} onChange={(e) => setF({ ...f, confirmPassword: e.target.value })} autoComplete="new-password" invalid={!!errors.confirmPassword} />
            </Field>
            <button className="btn btn-navy btn-lg w-full" disabled={!!busy}>
              {busy ? "Saving…" : reset ? "Update password" : "Activate & continue"}
            </button>
            <p className="text-center text-sm text-ink-3 mt-4 flex items-center justify-center gap-1">
              <Clock className="w-3.5 h-3.5" /> This link expires on {fmtDateTime(ctx.data.expiresAt)}.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
