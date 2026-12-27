"use client";

import { Building2, CreditCard, Gauge, Globe, KeyRound, Mail, Pencil, Plus, Send, ShieldCheck, Users, FileHeart } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell";
import { PasswordForm, useSubmit } from "@/components/password-form";
import { ScorecardTemplateForm, type ScorecardTemplate } from "@/components/scorecard-template-form";
import { WebsiteForm, type Website } from "@/components/website-form";
import { useAuth, useToast } from "@/components/providers";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { fmtDateTime } from "@/lib/format";
import { Async, Card, Field, FilePicker, Input, Menu, Modal, PageHead, Pill, Select, Spinner, StatusPill, Switch, Tabs, Textarea, UserCell } from "@/components/ui";

interface Institution {
  name: string;
  shortName: string;
  tagline: string;
  portalTitle: string;
  email: string;
  phone: string;
  gstin: string;
  sacCode: string;
  address: string;
  announcement?: string;
  logoPath?: string | null;
}
interface Payment {
  mode: "test" | "live";
  keyId: string;
  gatewayMode: string;
  keyIdEnv: string;
  secretConfigured: boolean;
  webhookConfigured: boolean;
  webhookUrl: string;
  fees: { single: number; series: number; complete: number };
}
interface Smtp {
  host: string;
  port: number;
  encryption: "SSL" | "TLS";
  username: string;
  fromName: string;
  passwordConfigured: boolean;
}
interface ExamRules {
  defaultDuration: number;
  positiveMarks: number;
  negativeMarks: number;
  autoSave: "every_answer" | "every_15s";
  maxTabSwitchWarnings: number;
  allowResume: boolean;
  autoSubmitOnTimeUp: boolean;
  requireResultApproval: boolean;
}
interface AllSettings {
  website: Website;
  institution: Institution;
  payment: Payment;
  smtp: Smtp;
  examRules: ExamRules;
  scorecard: ScorecardTemplate;
}
interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: "super_admin" | "exam_controller" | "accounts";
  status: string;
  avatarColor: string | null;
  lastLoginAt: string | null;
}
const ROLES = [
  ["super_admin", "Super admin"],
  ["exam_controller", "Exam controller"],
  ["accounts", "Accounts"],
] as const;

type Tab = "institution" | "website" | "payment" | "smtp" | "rules" | "scorecard" | "users" | "account";
const TABS: { key: Tab; label: string; icon: typeof Building2 }[] = [
  { key: "institution", label: "Institution", icon: Building2 },
  { key: "website", label: "Website", icon: Globe },
  { key: "payment", label: "Razorpay", icon: CreditCard },
  { key: "smtp", label: "SMTP email", icon: Mail },
  { key: "rules", label: "Examination rules", icon: Gauge },
  { key: "scorecard", label: "Scorecard", icon: FileHeart },
  { key: "users", label: "Admin users", icon: Users },
  { key: "account", label: "My account", icon: KeyRound },
];

export default function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const { can } = useAuth();
  const manage = can("settings.manage");
  const tabs = manage ? TABS : TABS.filter((t) => t.key === "account");
  const requested = params.get("tab") as Tab | null;
  const tab: Tab = tabs.some((t) => t.key === requested) ? (requested as Tab) : tabs[0].key;
  const settings = useApi<AllSettings>(manage ? "/api/admin/settings" : null);

  return (
    <AppShell panel="admin" title="Settings">
      <PageHead title="Settings" sub="Institution details, payment gateway, email, examinations and admin users." />
      <Tabs tabs={tabs} value={tab} onChange={(k) => router.replace(`/admin/settings?tab=${k}`, { scroll: false })} className="mb-6" />
      {tab === "account" ? (
        <Card title="Change password" className="max-w-xl">
          <PasswordForm />
        </Card>
      ) : tab === "users" ? (
        <AdminUsers />
      ) : (
        <Async state={settings}>
          {(s) => (
            <>
              {tab === "institution" && <InstitutionForm value={s.institution} onSaved={(v) => settings.setData((x) => (x ? { ...x, institution: v } : x))} />}
              {tab === "website" && <WebsiteForm value={s.website} onSaved={(v) => settings.setData((x) => (x ? { ...x, website: v } : x))} />}
              {tab === "payment" && <PaymentForm value={s.payment} onSaved={() => settings.reload()} />}
              {tab === "smtp" && <SmtpForm value={s.smtp} onSaved={(v) => settings.setData((x) => (x ? { ...x, smtp: { ...x.smtp, ...v } } : x))} />}
              {tab === "rules" && <RulesForm value={s.examRules} onSaved={(v) => settings.setData((x) => (x ? { ...x, examRules: v } : x))} />}
              {tab === "scorecard" && (
                <Card title="Scorecard template" className="max-w-3xl">
                  <ScorecardTemplateForm value={s.scorecard} onSaved={(v) => settings.setData((x) => (x ? { ...x, scorecard: v } : x))} />
                </Card>
              )}
            </>
          )}
        </Async>
      )}
    </AppShell>
  );
}

function SaveButton({ saving, children = "Save" }: { saving: boolean; children?: ReactNode }) {
  return (
    <button type="submit" className="btn btn-navy" disabled={saving}>
      {saving && <Spinner />} {children}
    </button>
  );
}

/* ------------------------------------------------------------ institution */
function InstitutionForm({ value, onSaved }: { value: Institution; onSaved: (v: Institution) => void }) {
  const [f, setF] = useState<Institution>({ ...value, announcement: value.announcement ?? "" });
  const [uploading, setUploading] = useState(false);
  const { errors, saving, submit } = useSubmit();
  const toast = useToast();
  const set = (k: keyof Institution) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const upload = async (file: File | null, err?: string) => {
    if (err) return toast.error("Upload failed", err);
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await http.post<{ path: string }>("/api/admin/settings/branding?kind=logo", fd);
      setF((x) => ({ ...x, logoPath: r.path }));
      toast.success("Logo uploaded");
    } catch (e) {
      toast.error("Upload failed", (e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card title="Institution details" className="max-w-4xl">
      <form
        className="grid md:grid-cols-2 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(async () => {
            const r = await http.put<Institution>("/api/admin/settings/institution", f);
            onSaved(r);
            return r;
          }, "Institution settings saved");
        }}
      >
        <Field label="Institution name" required error={errors.name}>
          <Input value={f.name} maxLength={150} invalid={!!errors.name} onChange={set("name")} />
        </Field>
        <Field label="Short name" required error={errors.shortName}>
          <Input value={f.shortName} maxLength={60} invalid={!!errors.shortName} onChange={set("shortName")} />
        </Field>
        <Field label="Portal title" required error={errors.portalTitle}>
          <Input value={f.portalTitle} maxLength={150} invalid={!!errors.portalTitle} onChange={set("portalTitle")} />
        </Field>
        <Field label="Tagline" error={errors.tagline}>
          <Input value={f.tagline} maxLength={60} onChange={set("tagline")} />
        </Field>
        <Field label="Support email" required error={errors.email}>
          <Input type="email" value={f.email} invalid={!!errors.email} onChange={set("email")} />
        </Field>
        <Field label="Support phone" required error={errors.phone}>
          <Input value={f.phone} maxLength={30} invalid={!!errors.phone} onChange={set("phone")} />
        </Field>
        <Field label="GSTIN" error={errors.gstin}>
          <Input value={f.gstin} maxLength={20} onChange={set("gstin")} />
        </Field>
        <Field label="SAC code" error={errors.sacCode}>
          <Input value={f.sacCode} maxLength={10} onChange={set("sacCode")} />
        </Field>
        <Field label="Logo">
          <FilePicker
            maxBytes={1024 * 1024}
            label={uploading ? "Uploading…" : f.logoPath ? "Replace logo" : "Upload logo"}
            hint="PNG/JPG up to 1 MB"
            // eslint-disable-next-line @next/next/no-img-element
            preview={f.logoPath ? <img src={`/api/files/${f.logoPath}`} alt="" className="max-h-16 mx-auto" /> : undefined}
            onFile={(file, err) => void upload(file, err)}
          />
        </Field>
        <Field label="Announcement banner" hint="Shown on the public home page. Leave empty to hide." error={errors.announcement}>
          <Input value={f.announcement ?? ""} maxLength={200} onChange={set("announcement")} />
        </Field>
        <Field label="Address" required error={errors.address} className="md:col-span-2">
          <Textarea rows={3} value={f.address} maxLength={500} invalid={!!errors.address} onChange={set("address")} />
        </Field>
        <div className="md:col-span-2">
          <SaveButton saving={saving || uploading} />
        </div>
      </form>
    </Card>
  );
}

/* ---------------------------------------------------------------- payment */
function PaymentForm({ value, onSaved }: { value: Payment; onSaved: () => void }) {
  const [f, setF] = useState({ mode: value.mode, keyId: value.keyId ?? "", single: String(value.fees.single), series: String(value.fees.series), complete: String(value.fees.complete) });
  const { errors, saving, submit } = useSubmit();
  const ok = value.secretConfigured && value.keyIdEnv;
  return (
    <Card title="Razorpay payment gateway" actions={<Pill tone={ok ? "green" : "gold"} dot>{ok ? "Connected" : "Not configured"}</Pill>} className="max-w-3xl">
      <form
        className="grid md:grid-cols-2 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(async () => {
            const r = await http.put("/api/admin/settings/payment", { mode: f.mode, keyId: f.keyId, fees: { single: Number(f.single), series: Number(f.series), complete: Number(f.complete) } });
            onSaved();
            return r;
          }, "Payment settings saved");
        }}
      >
        <Field label="Mode" error={errors.mode}>
          <Select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value as "test" | "live" })}>
            <option value="test">Test</option>
            <option value="live">Live</option>
          </Select>
        </Field>
        <Field label="Key ID (display only)" error={errors.keyId} hint="Keys and secrets are read from the server environment (.env). They are never shown or stored here.">
          <Input value={f.keyId} maxLength={60} onChange={(e) => setF({ ...f, keyId: e.target.value })} />
        </Field>
        <Field label="Environment key">
          <Input value={value.keyIdEnv || "Not set"} readOnly />
        </Field>
        <Field label="Key secret / Webhook secret">
          <Input value={`${value.secretConfigured ? "Secret set" : "Secret missing"} · ${value.webhookConfigured ? "Webhook secret set" : "Webhook secret missing"}`} readOnly />
        </Field>
        <Field label="Webhook URL" className="md:col-span-2">
          <Input value={value.webhookUrl} readOnly onFocus={(e) => e.currentTarget.select()} />
        </Field>
        <Field label="Single exam fee (₹)" error={errors["fees.single"]}>
          <Input type="number" min={1} value={f.single} invalid={!!errors["fees.single"]} onChange={(e) => setF({ ...f, single: e.target.value })} />
        </Field>
        <Field label="Series fee (₹)" error={errors["fees.series"]}>
          <Input type="number" min={1} value={f.series} invalid={!!errors["fees.series"]} onChange={(e) => setF({ ...f, series: e.target.value })} />
        </Field>
        <Field label="Complete fee (₹)" error={errors["fees.complete"]}>
          <Input type="number" min={1} value={f.complete} invalid={!!errors["fees.complete"]} onChange={(e) => setF({ ...f, complete: e.target.value })} />
        </Field>
        <div className="md:col-span-2">
          <SaveButton saving={saving} />
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------- smtp */
function SmtpForm({ value, onSaved }: { value: Smtp; onSaved: (v: Smtp) => void }) {
  const [f, setF] = useState({ host: value.host, port: String(value.port), encryption: value.encryption, username: value.username, fromName: value.fromName });
  const { errors, saving, submit } = useSubmit();
  const [testing, setTesting] = useState(false);
  const toast = useToast();
  const test = async () => {
    setTesting(true);
    try {
      const r = await http.post<{ to: string }>("/api/admin/settings/test-email");
      toast.info("Test email sent", `Sent to ${r.to}.`);
    } catch (e) {
      toast.error("Could not send test email", (e as Error).message);
    } finally {
      setTesting(false);
    }
  };
  return (
    <Card title="SMTP email" className="max-w-3xl">
      <form
        className="grid md:grid-cols-2 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(async () => {
            const r = await http.put<Smtp>("/api/admin/settings/smtp", { ...f, port: Number(f.port) });
            onSaved(r);
            return r;
          }, "SMTP settings saved");
        }}
      >
        <Field label="SMTP host" error={errors.host}>
          <Input value={f.host} maxLength={190} onChange={(e) => setF({ ...f, host: e.target.value })} />
        </Field>
        <Field label="Port" error={errors.port}>
          <Input type="number" min={1} max={65535} value={f.port} invalid={!!errors.port} onChange={(e) => setF({ ...f, port: e.target.value })} />
        </Field>
        <Field label="Encryption" error={errors.encryption}>
          <Select value={f.encryption} onChange={(e) => setF({ ...f, encryption: e.target.value as "SSL" | "TLS" })}>
            <option value="SSL">SSL</option>
            <option value="TLS">TLS</option>
          </Select>
        </Field>
        <Field label="Username" error={errors.username}>
          <Input value={f.username} maxLength={190} autoComplete="off" onChange={(e) => setF({ ...f, username: e.target.value })} />
        </Field>
        <Field label="Password" hint="Set SMTP_PASSWORD in the server environment (.env). It is never entered or shown here.">
          <Input value={value.passwordConfigured ? "Configured" : "Not configured"} readOnly />
        </Field>
        <Field label="From name" error={errors.fromName}>
          <Input value={f.fromName} maxLength={120} onChange={(e) => setF({ ...f, fromName: e.target.value })} />
        </Field>
        <div className="md:col-span-2 flex gap-2">
          <button type="button" className="btn btn-ghost" disabled={testing} onClick={() => void test()}>
            {testing ? <Spinner /> : <Send />} Send test email
          </button>
          <SaveButton saving={saving} />
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ rules */
function RulesForm({ value, onSaved }: { value: ExamRules; onSaved: (v: ExamRules) => void }) {
  const [f, setF] = useState({
    defaultDuration: String(value.defaultDuration),
    positiveMarks: String(value.positiveMarks),
    negativeMarks: String(value.negativeMarks),
    autoSave: value.autoSave,
    maxTabSwitchWarnings: String(value.maxTabSwitchWarnings),
    allowResume: value.allowResume,
    autoSubmitOnTimeUp: value.autoSubmitOnTimeUp,
    requireResultApproval: value.requireResultApproval,
  });
  const { errors, saving, submit } = useSubmit();
  const num = (k: "defaultDuration" | "positiveMarks" | "negativeMarks" | "maxTabSwitchWarnings", label: string, hint?: string) => (
    <Field label={label} error={errors[k]} hint={hint}>
      <Input type="number" value={f[k]} invalid={!!errors[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </Field>
  );
  return (
    <Card title="Default examination rules" className="max-w-3xl">
      <form
        className="grid md:grid-cols-2 gap-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit(async () => {
            const body = { ...f, defaultDuration: Number(f.defaultDuration), positiveMarks: Number(f.positiveMarks), negativeMarks: Number(f.negativeMarks), maxTabSwitchWarnings: Number(f.maxTabSwitchWarnings) };
            const r = await http.put<ExamRules>("/api/admin/settings/exam-rules", body);
            onSaved(r);
            return r;
          }, "Examination rules saved");
        }}
      >
        {num("defaultDuration", "Default duration (min)")}
        {num("positiveMarks", "Positive marks")}
        {num("negativeMarks", "Negative marks", "Enter as a positive number, e.g. 1.")}
        <Field label="Auto-save interval" error={errors.autoSave}>
          <Select value={f.autoSave} onChange={(e) => setF({ ...f, autoSave: e.target.value as ExamRules["autoSave"] })}>
            <option value="every_answer">On every answer</option>
            <option value="every_15s">Every 15 seconds</option>
          </Select>
        </Field>
        {num("maxTabSwitchWarnings", "Max tab-switch warnings")}
        <div className="md:col-span-2 grid gap-3">
          <Switch checked={f.allowResume} onChange={(v) => setF({ ...f, allowResume: v })} label="Allow resume after an admin stop" />
          <Switch checked={f.autoSubmitOnTimeUp} onChange={(v) => setF({ ...f, autoSubmitOnTimeUp: v })} label="Auto-submit when server time ends" />
          <Switch checked={f.requireResultApproval} onChange={(v) => setF({ ...f, requireResultApproval: v })} label="Require result approval before publishing" />
        </div>
        <div className="md:col-span-2">
          <SaveButton saving={saving} />
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------ admin users */
function AdminUsers() {
  const list = useApi<AdminUser[]>("/api/admin/users");
  const { user: me } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState<AdminUser | "new" | null>(null);

  const resend = async (u: AdminUser) => {
    try {
      await http.post(`/api/admin/users/${u.id}`);
      toast.success("Activation link sent", u.email);
    } catch (e) {
      toast.error("Could not send", (e as Error).message);
    }
  };

  return (
    <>
      <Card
        title="Admin users"
        noBody
        actions={
          <button type="button" className="btn btn-navy btn-sm" onClick={() => setEditing("new")}>
            <Plus /> Invite admin
          </button>
        }
      >
        <Async state={list}>
          {(rows) => (
            <div className="table-wrap">
              <table className="table-x">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Last login</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <UserCell name={u.name} color={u.avatarColor} />
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <Pill tone={u.role === "super_admin" ? "violet" : u.role === "exam_controller" ? "teal" : "gold"}>{ROLES.find((r) => r[0] === u.role)?.[1]}</Pill>
                      </td>
                      <td>
                        <StatusPill status={u.status} />
                      </td>
                      <td className="whitespace-nowrap text-sm">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "Never"}</td>
                      <td className="text-end">
                        <Menu
                          items={[
                            { label: "Edit", icon: Pencil, onClick: () => setEditing(u) },
                            { label: "Resend activation link", icon: Send, onClick: () => void resend(u), hidden: u.status !== "pending" },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>
      {editing && (
        <AdminUserModal
          user={editing === "new" ? null : editing}
          self={editing !== "new" && editing.id === me?.id}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void list.reload();
          }}
        />
      )}
    </>
  );
}

function AdminUserModal({ user, self, onClose, onSaved }: { user: AdminUser | null; self: boolean; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: user?.name ?? "", email: user?.email ?? "", role: user?.role ?? "exam_controller", status: user?.status ?? "active" });
  const { errors, saving, submit } = useSubmit();
  const go = async () => {
    const body = user ? { name: f.name, email: f.email, role: f.role, status: f.status } : { name: f.name, email: f.email, role: f.role };
    const r = await submit(() => (user ? http.put(`/api/admin/users/${user.id}`, body) : http.post("/api/admin/users", body)), user ? "Admin user updated" : "Invitation sent");
    if (r) onSaved();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={user ? "Edit admin user" : "Invite admin"}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void go()}>
            {saving ? <Spinner /> : <ShieldCheck />} {user ? "Save" : "Send invitation"}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Name" required error={errors.name}>
          <Input value={f.name} maxLength={150} invalid={!!errors.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Email" required error={errors.email}>
          <Input type="email" value={f.email} invalid={!!errors.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Role" error={errors.role} hint={self ? "You cannot change your own role." : undefined}>
          <Select value={f.role} disabled={self} onChange={(e) => setF({ ...f, role: e.target.value as AdminUser["role"] })}>
            {ROLES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        {user && (
          <Field label="Status" error={errors.status}>
            <Select value={f.status} disabled={self} onChange={(e) => setF({ ...f, status: e.target.value })}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="blocked">Blocked</option>
              {user.status === "pending" && <option value="pending">Pending</option>}
            </Select>
          </Field>
        )}
        {!user && <p className="text-sm text-ink-3">An activation link is emailed so the new admin can set their own password.</p>}
      </div>
    </Modal>
  );
}
