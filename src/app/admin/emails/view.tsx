"use client";

import { CheckCheck, Hourglass, Mail, MailPlus, OctagonAlert, Pencil, Send } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AudienceSelect, type Audience } from "@/components/audience-select";
import { useSubmit } from "@/components/password-form";
import { useApi, usePaged } from "@/hooks/use-api";
import { useListQuery } from "@/hooks/use-list";
import { http } from "@/lib/client";
import { fmtDateTime, num } from "@/lib/format";
import { useToast } from "@/components/providers";
import { Async, Card, EmptyState, Field, Input, LoadingBlock, Modal, PageHead, Pagination, SearchBox, Select, Spinner, StatCard, StatusPill, Switch, Textarea } from "@/components/ui";

interface Template {
  id: number;
  key: string;
  name: string;
  subject: string;
  body: string;
  isActive: boolean;
}
interface Log {
  id: number;
  recipient: string;
  templateName: string | null;
  subject: string;
  status: string;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
}
type Stats = { sent30: number; deliveredRate: number | null; queued: number; bounced: number };
const VARIABLES = ["name", "reg_no", "amount", "txn_id", "invoice_no", "exam_title", "date", "link", "institution"];

export default function EmailsView() {
  const templates = useApi<Template[]>("/api/admin/emails/templates");
  const list = useListQuery("/api/admin/emails", { status: "" }, { pageSize: 15 });
  const logs = usePaged<Log, { stats: Stats }>(list.url);
  const [editing, setEditing] = useState<Template | null>(null);
  const [compose, setCompose] = useState(false);
  const s = logs.meta?.stats;

  return (
    <AppShell panel="admin" title="Email Management">
      <PageHead
        title="Email management"
        sub="SMTP templates, bulk emails and delivery logs."
        actions={
          <button type="button" className="btn btn-navy" onClick={() => setCompose(true)}>
            <MailPlus /> Compose bulk email
          </button>
        }
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={Mail} tone="navy" label="Sent (30 days)" value={s ? num(s.sent30) : "—"} />
        <StatCard icon={CheckCheck} tone="green" label="Delivered" value={s && s.deliveredRate !== null ? `${s.deliveredRate}%` : "—"} />
        <StatCard icon={Hourglass} tone="gold" label="Queued" value={s ? num(s.queued) : "—"} />
        <StatCard icon={OctagonAlert} tone="rose" label="Bounced" value={s ? num(s.bounced) : "—"} />
      </div>

      <Card title="Email templates" noBody className="mb-6">
        <Async state={templates}>
          {(rows) => (
            <div className="table-wrap">
              <table className="table-x">
                <thead>
                  <tr>
                    <th>Template</th>
                    <th>Key</th>
                    <th>Subject</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((t) => (
                    <tr key={t.id}>
                      <td className="t-strong">{t.name}</td>
                      <td>
                        <code>{t.key}</code>
                      </td>
                      <td className="text-sm">{t.subject}</td>
                      <td>
                        <StatusPill status={t.isActive ? "active" : "inactive"} />
                      </td>
                      <td className="text-end">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(t)}>
                          <Pencil /> Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Async>
      </Card>

      <div className="card-x">
        <div className="card-x-head">
          <h5>Delivery log</h5>
          <div className="toolbar">
            <SearchBox value={list.q} onChange={list.setQ} placeholder="Search recipient or subject…" />
            <Select className="form-select-sm !w-auto" value={String(list.filters.status)} onChange={(e) => list.setFilter("status", e.target.value)}>
              <option value="">All statuses</option>
              {["queued", "sent", "delivered", "opened", "bounced", "failed", "skipped"].map((x) => (
                <option key={x} value={x}>
                  {x.charAt(0).toUpperCase() + x.slice(1)}
                </option>
              ))}
            </Select>
          </div>
        </div>
        {logs.loading && !logs.rows.length ? (
          <LoadingBlock />
        ) : logs.error ? (
          <div className="card-x-body text-rose text-sm">{logs.error.message}</div>
        ) : !logs.rows.length ? (
          <EmptyState icon={Mail} title="No emails" message="Emails sent by the portal are logged here." />
        ) : (
          <div className="table-wrap">
            <table className="table-x">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Template</th>
                  <th>Subject</th>
                  <th>Sent at</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {logs.rows.map((l) => (
                  <tr key={l.id}>
                    <td>{l.recipient}</td>
                    <td>{l.templateName ?? <span className="text-ink-3">Custom</span>}</td>
                    <td className="text-sm max-w-[320px] truncate">{l.subject}</td>
                    <td className="whitespace-nowrap">{fmtDateTime(l.sentAt ?? l.createdAt)}</td>
                    <td>
                      <span title={l.error ?? undefined}>
                        <StatusPill status={l.status === "opened" ? "delivered" : l.status} label={l.status.charAt(0).toUpperCase() + l.status.slice(1)} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {logs.meta && logs.meta.total > 0 && (
          <div className="card-x-body border-t border-line !py-3">
            <Pagination page={logs.meta.page} totalPages={logs.meta.totalPages} total={logs.meta.total} pageSize={logs.meta.pageSize} onPage={list.setPage} />
          </div>
        )}
      </div>

      {editing && (
        <TemplateModal
          t={editing}
          onClose={() => setEditing(null)}
          onSaved={(t) => {
            templates.setData((rows) => rows?.map((x) => (x.id === t.id ? t : x)));
            setEditing(null);
          }}
          onTested={() => void logs.reload()}
        />
      )}
      {compose && templates.data && (
        <ComposeModal
          templates={templates.data}
          onClose={() => setCompose(false)}
          onSent={() => {
            setCompose(false);
            void logs.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function TemplateModal({ t, onClose, onSaved, onTested }: { t: Template; onClose: () => void; onSaved: (t: Template) => void; onTested: () => void }) {
  const [f, setF] = useState({ subject: t.subject, body: t.body, isActive: t.isActive });
  const { errors, saving, submit } = useSubmit();
  const [testing, setTesting] = useState(false);
  const toast = useToast();
  const test = async () => {
    setTesting(true);
    try {
      const r = await http.post<{ to: string }>(`/api/admin/emails/templates/${t.id}`);
      toast.info("Test email sent", `Sent to ${r.to} using the saved version of this template.`);
      onTested();
    } catch (e) {
      toast.error("Could not send test", (e as Error).message);
    } finally {
      setTesting(false);
    }
  };
  const save = async () => {
    const r = await submit(() => http.put<Template>(`/api/admin/emails/templates/${t.id}`, f), "Email template saved");
    if (r) onSaved(r);
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Edit template — ${t.name}`}
      footer={
        <>
          <button type="button" className="btn btn-ghost" disabled={testing} onClick={() => void test()}>
            {testing ? <Spinner /> : <Send />} Send test
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void save()}>
            {saving && <Spinner />} Save template
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <Field label="Subject" required error={errors.subject}>
          <Input value={f.subject} maxLength={255} invalid={!!errors.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
        </Field>
        <Field label="Body" required error={errors.body}>
          <Textarea rows={10} className="font-mono text-sm" value={f.body} maxLength={20000} invalid={!!errors.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        </Field>
        <small className="text-ink-3">
          Variables:{" "}
          {VARIABLES.map((v, i) => (
            <span key={v}>
              {i > 0 && ", "}
              <code>{`{{${v}}}`}</code>
            </span>
          ))}
        </small>
        <Switch checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label="Active (inactive templates are not sent automatically)" />
      </div>
    </Modal>
  );
}

function ComposeModal({ templates, onClose, onSent }: { templates: Template[]; onClose: () => void; onSent: () => void }) {
  const [aud, setAud] = useState<Audience>({ audience: "all", batchId: null });
  const [f, setF] = useState({ templateKey: "", subject: "", message: "" });
  const { errors, saving, submit } = useSubmit();
  const toast = useToast();
  const pickTemplate = (key: string) => {
    const t = templates.find((x) => x.key === key);
    setF({ templateKey: key, subject: t ? t.subject : f.subject, message: t ? t.body : f.message });
  };
  const go = async () => {
    const r = await submit(() => http.post<{ recipients: number }>("/api/admin/emails", { ...aud, ...f, templateKey: f.templateKey || null }), "Bulk email queued");
    if (r) {
      toast.info("Emails queued", `${r.recipients} recipient${r.recipients === 1 ? "" : "s"}.`);
      onSent();
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Compose bulk email"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-navy" disabled={saving} onClick={() => void go()}>
            {saving ? <Spinner /> : <Send />} Queue emails
          </button>
        </>
      }
    >
      <div className="grid md:grid-cols-2 gap-4">
        <Field label="Recipients" error={errors.batchId ?? errors.audience}>
          <AudienceSelect value={aud} onChange={setAud} />
        </Field>
        <Field label="Template (optional)">
          <Select value={f.templateKey} onChange={(e) => pickTemplate(e.target.value)}>
            <option value="">— None —</option>
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subject" required error={errors.subject} className="md:col-span-2">
          <Input value={f.subject} maxLength={255} invalid={!!errors.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
        </Field>
        <Field label="Message" required error={errors.message} hint="Variables such as {{name}} and {{reg_no}} are filled in for each student." className="md:col-span-2">
          <Textarea rows={8} value={f.message} maxLength={10000} invalid={!!errors.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
