"use client";

import { useState, type FormEvent } from "react";
import { ApiClientError, http } from "@/lib/client";
import { useToast } from "@/components/providers";
import { Field, Input, Spinner } from "@/components/ui";

export type Errors = Record<string, string | undefined>;

/** Shared submit helper: toasts, field errors from the API envelope, saving flag. */
export function useSubmit() {
  const toast = useToast();
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const submit = async <T,>(fn: () => Promise<T>, success: string): Promise<T | null> => {
    setSaving(true);
    setErrors({});
    try {
      const r = await fn();
      toast.success(success);
      return r;
    } catch (e) {
      if (e instanceof ApiClientError && e.fields) setErrors(e.fields);
      toast.error("Could not save", (e as Error).message);
      return null;
    } finally {
      setSaving(false);
    }
  };
  return { errors, saving, submit };
}

/** Change password for the signed-in user (student profile and admin "My account"). */
export function PasswordForm() {
  const [f, setF] = useState({ currentPassword: "", password: "", confirmPassword: "" });
  const { errors, saving, submit } = useSubmit();
  const [local, setLocal] = useState<Errors>({});
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const l: Errors = {};
    if (!f.currentPassword) l.currentPassword = "Enter your current password.";
    if (f.password.length < 8) l.password = "Use at least 8 characters.";
    if (f.password !== f.confirmPassword) l.confirmPassword = "Passwords do not match.";
    setLocal(l);
    if (Object.keys(l).length) return;
    const r = await submit(() => http.post("/api/auth/change-password", f), "Password changed successfully");
    if (r !== null) setF({ currentPassword: "", password: "", confirmPassword: "" });
  };
  const err = (k: string) => local[k] ?? errors[k];
  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 max-w-[480px]">
      <Field label="Current password" required error={err("currentPassword")}>
        <Input type="password" autoComplete="current-password" value={f.currentPassword} invalid={!!err("currentPassword")} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} />
      </Field>
      <Field label="New password" required error={err("password")} hint="At least 8 characters.">
        <Input type="password" autoComplete="new-password" value={f.password} invalid={!!err("password")} onChange={(e) => setF({ ...f, password: e.target.value })} />
      </Field>
      <Field label="Confirm new password" required error={err("confirmPassword")}>
        <Input type="password" autoComplete="new-password" value={f.confirmPassword} invalid={!!err("confirmPassword")} onChange={(e) => setF({ ...f, confirmPassword: e.target.value })} />
      </Field>
      <div>
        <button className="btn btn-navy" disabled={saving}>
          {saving && <Spinner />} Update password
        </button>
      </div>
    </form>
  );
}
