"use client";

import { ArrowLeft, MailCheck, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/hooks/use-api";
import { http, type ApiClientError } from "@/lib/client";
import { useInstitution } from "@/components/site";
import { Brand, Field, FormError, Input } from "@/components/ui";

export default function ForgotPasswordView() {
  const inst = useInstitution();
  const back = useSearchParams().get("as") === "admin" ? "/admin" : "/student";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<{ field?: string; form?: string }>({});
  const { run, busy } = useAction();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError({});
    await run("send", async () => {
      try {
        const r = await http.post<{ message: string }>("/api/auth/forgot-password", { email });
        setSent(r.message);
      } catch (err) {
        const ae = err as ApiClientError;
        setError({ field: ae.fields.email, form: ae.fields.email ? undefined : ae.message });
      }
    });
  };

  return (
    <div className="min-h-screen bg-bg flex items-center py-10">
      <div className="w-full mx-auto px-4" style={{ maxWidth: 460 }}>
        <div className="flex justify-center mb-6">
          <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
        </div>
        <form className="card-x p-6 md:p-12" onSubmit={submit} noValidate>
          {sent ? (
            <div className="text-center">
              <div className="overlay-ico ico-green" style={{ width: 64, height: 64 }}>
                <MailCheck />
              </div>
              <h4 className="font-extrabold text-xl mb-2">Check your email</h4>
              <p className="text-ink-3 text-sm mb-6">{sent}</p>
            </div>
          ) : (
            <>
              <div className="overlay-ico ico-gold" style={{ width: 64, height: 64 }}>
                <ShieldCheck />
              </div>
              <h4 className="text-center font-extrabold text-xl mb-1">Forgot password?</h4>
              <p className="text-center text-ink-3 text-sm mb-6">Enter your registered email and we&apos;ll send you a reset link.</p>
              <FormError message={error.form} />
              <Field label="Registered email" error={error.field} className="mb-6">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" invalid={!!error.field} />
              </Field>
              <button className="btn btn-navy btn-lg w-full" disabled={!!busy}>
                {busy ? "Sending…" : "Send reset link"}
              </button>
            </>
          )}
          <p className="text-center text-sm mt-4">
            <Link href={back} className="inline-flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> Back to login
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
