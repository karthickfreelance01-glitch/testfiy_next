"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AudienceSelect, type Audience } from "@/components/audience-select";
import { NotificationList } from "@/components/notification-list";
import { useSubmit } from "@/components/password-form";
import { http } from "@/lib/client";
import { useAuth } from "@/components/providers";
import { Card, Check, Field, Input, PageHead, Select, Spinner, Textarea } from "@/components/ui";

const TYPES = [
  ["exam.scheduled", "Examination scheduled"],
  ["exam.reminder", "Examination reminder"],
  ["result.published", "Result published"],
  ["general", "General announcement"],
] as const;

export default function AdminNotifications() {
  const { can } = useAuth();
  const send = can("notifications.send");
  return (
    <AppShell panel="admin" title="Notifications">
      <PageHead title="Notifications" sub={send ? "Send dashboard notifications to students and review system alerts." : "Your system alerts."} />
      <div className="grid xl:grid-cols-12 gap-6">
        {send && (
          <div className="xl:col-span-5">
            <SendForm />
          </div>
        )}
        <div className={send ? "xl:col-span-7" : "xl:col-span-12"}>
          <NotificationList title="Admin alerts" className="h-full" />
        </div>
      </div>
    </AppShell>
  );
}

function SendForm() {
  const [aud, setAud] = useState<Audience>({ audience: "all", batchId: null });
  const [f, setF] = useState({ type: "general", title: "", message: "", dashboard: true, email: false });
  const { errors, saving, submit } = useSubmit();
  const go = async () => {
    const r = await submit(() => http.post<{ recipients: number }>("/api/admin/notifications", { ...aud, ...f }), "Notification sent");
    if (r) setF({ ...f, title: "", message: "" });
  };
  return (
    <Card title="Send notification">
      <form
        className="grid gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        <Field label="Audience" error={errors.batchId ?? errors.audience}>
          <AudienceSelect value={aud} onChange={setAud} invalid={!!errors.batchId} />
        </Field>
        <Field label="Type" error={errors.type}>
          <Select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title" required error={errors.title}>
          <Input value={f.title} maxLength={160} invalid={!!errors.title} placeholder="Model Exam 04 scheduled" onChange={(e) => setF({ ...f, title: e.target.value })} />
        </Field>
        <Field label="Message" required error={errors.message}>
          <Textarea rows={4} value={f.message} maxLength={2000} invalid={!!errors.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        </Field>
        <div className="flex flex-wrap gap-5">
          <Check checked={f.dashboard} onChange={(v) => setF({ ...f, dashboard: v })} label={<span className="text-sm">Dashboard</span>} />
          <Check checked={f.email} onChange={(v) => setF({ ...f, email: v })} label={<span className="text-sm">Email</span>} />
        </div>
        {errors.form && <div className="invalid-feedback block">{errors.form}</div>}
        <button type="submit" className="btn btn-navy w-full" disabled={saving}>
          {saving ? <Spinner /> : <Send />} Send notification
        </button>
      </form>
    </Card>
  );
}
