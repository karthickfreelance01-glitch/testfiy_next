"use client";

import { GraduationCap, Info, Lock, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApi, useAction } from "@/hooks/use-api";
import { http, type ApiClientError } from "@/lib/client";
import { useAuth } from "@/components/providers";
import { isAdminRole } from "@/lib/permissions";
import { type Institution } from "@/components/site";
import { Brand, Check, Field, FormError, Input, Pill, Spinner } from "@/components/ui";

interface HomeLite {
  institution: Institution;
  sessions: { status: string; exam: { title: string; totalQuestions: number; totalMarks: number; durationMinutes: number } }[];
}

/** Only allow same-site relative redirects. */
const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n : null);

/** The sign-in screen behind /student and /admin. */
export default function LoginView({ as: role = "student" }: { as?: "student" | "admin" }) {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh, user, home } = useAuth();
  const { data } = useApi<HomeLite>("/api/public/home");
  const [f, setF] = useState({ identifier: "", password: "", remember: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const { run, busy } = useAction();
  const inst = data?.institution;
  const live = data?.sessions.find((s) => s.status === "live");
  const ref = live ?? data?.sessions[0];
  /** The page the visitor was on their way to, if it belongs to this sign-in, otherwise their home page. */
  const destination = (fallback: string) => {
    const next = safeNext(params.get("next"));
    return next && next.startsWith("/admin/") === (role === "admin") ? next : fallback;
  };

  // Someone already signed in for this side goes straight in.
  const signedIn = !!user && isAdminRole(user.role) === (role === "admin");
  const target = signedIn ? destination(home) : null;
  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    await run("login", async () => {
      try {
        const r = await http.post<{ redirect: string }>("/api/auth/login", { ...f, role });
        await refresh();
        router.replace(destination(r.redirect));
      } catch (err) {
        const ae = err as ApiClientError;
        setErrors(ae.fields ?? {});
        setFormError(ae.message);
      }
    });
  };

  return (
    <div className="auth-wrap">
      <aside className="auth-side">
        <div className="relative">
          <Brand light name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
        </div>
        <div className="relative">
          {live && (
            <Pill live className="mb-4">
              {live.exam.title.toUpperCase()} IS LIVE
            </Pill>
          )}
          <h2 className="mb-4">
            Learn. Practice. Achieve.
          </h2>
          <p style={{ color: "#c3d0ea", maxWidth: 440 }}>Log in to check your batch, join live examinations, follow your results and download your scorecard.</p>
          <div className="flex gap-8 mt-6">
            {[
              [ref?.exam.totalMarks ?? 720, "Max marks"],
              [ref?.exam.totalQuestions ?? 180, "Questions"],
              [ref?.exam.durationMinutes ?? 200, "Minutes"],
            ].map(([v, l]) => (
              <div key={l}>
                <div className="font-head font-extrabold text-3xl">{v}</div>
                <small style={{ color: "#9fb4dc" }}>{l}</small>
              </div>
            ))}
          </div>
        </div>
        <small className="relative" style={{ color: "#8fa3cc" }}>
          © {new Date().getFullYear()} {inst?.name ?? "TESTIFY"} · Independent model test series
        </small>
      </aside>
      <main className="auth-main">
        <div className="auth-box">
          <div className="lg:hidden mb-6">
            <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
          </div>
          <h3 className="font-extrabold text-2xl mb-1">Welcome back</h3>
          <p className="text-ink-3 mb-6">Log in to continue to your dashboard.</p>
          <div className="role-tabs mb-6">
            <Link href="/student" className={role === "student" ? "active" : ""}>
              <GraduationCap className="w-4 h-4" /> Student
            </Link>
            <Link href="/admin" className={role === "admin" ? "active" : ""}>
              <ShieldCheck className="w-4 h-4" /> Administrator
            </Link>
          </div>
          <form onSubmit={submit} noValidate className="grid gap-4">
            <FormError message={formError} />
            <Field label={role === "admin" ? "Admin email" : "Email or registration number"} error={errors.identifier}>
              <div className="input-group">
                <span className="input-group-text">
                  <User className="w-4 h-4" />
                </span>
                <Input value={f.identifier} onChange={(e) => setF({ ...f, identifier: e.target.value })} placeholder={role === "admin" ? "admin@example.com" : "e.g. NMX26-00142"} autoComplete="username" invalid={!!errors.identifier} />
              </div>
            </Field>
            <div>
              <div className="flex justify-between">
                <label className="form-label">Password</label>
                <Link href="/forgot-password" className="text-sm font-semibold">
                  Forgot password?
                </Link>
              </div>
              <div className="input-group">
                <span className="input-group-text">
                  <Lock className="w-4 h-4" />
                </span>
                <Input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} placeholder="••••••••" autoComplete="current-password" invalid={!!errors.password} />
              </div>
              {errors.password && <div className="invalid-feedback">{errors.password}</div>}
            </div>
            <Check checked={f.remember} onChange={(v) => setF({ ...f, remember: v })} label="Keep me signed in on this device" />
            <button className="btn btn-navy btn-lg w-full mt-2" disabled={!!busy}>
              {busy ? (
                <>
                  <Spinner /> Signing in…
                </>
              ) : role === "admin" ? (
                "Login to admin panel"
              ) : (
                "Login to student dashboard"
              )}
            </button>
          </form>
          <p className="text-center text-ink-3 text-sm mt-6" style={{ visibility: role === "admin" ? "hidden" : "visible" }}>
            New student?{" "}
            <Link href="/register" className="font-semibold">
              Register for the model examination
            </Link>
          </p>
          <div className="bg-bg rounded-xl p-3 mt-6 text-sm text-ink-2 flex gap-2">
            <Info className="w-4 h-4 text-navy-800 shrink-0 mt-0.5" />
            <span>Students sign in with the password set at registration or from the activation email. Administrators sign in with the account created for them.</span>
          </div>
        </div>
      </main>
    </div>
  );
}
