"use client";

import { useState } from "react";
import { useSubmit } from "@/components/password-form";
import { useToast } from "@/components/providers";
import { http } from "@/lib/client";
import { Field, FilePicker, Input, Spinner, Switch } from "@/components/ui";

export interface ScorecardTemplate {
  signatoryTitle: string;
  signatoryName: string;
  showPercentile: boolean;
  showCategoryRank: boolean;
  watermark: string;
  logoPath: string | null;
  signaturePath: string | null;
}

/** Scorecard template editor (Scorecard Management modal and Settings › Scorecard tab). */
export function ScorecardTemplateForm({ value, onSaved, formId, hideSubmit }: { value: ScorecardTemplate; onSaved: (v: ScorecardTemplate) => void; formId?: string; hideSubmit?: boolean }) {
  const [f, setF] = useState(value);
  const [uploading, setUploading] = useState<"logo" | "signature" | null>(null);
  const toast = useToast();
  const { errors, saving, submit } = useSubmit();

  const upload = async (kind: "logo" | "signature", file: File | null, err?: string) => {
    if (err) return toast.error("Upload failed", err);
    if (!file) return;
    setUploading(kind);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await http.post<{ path: string }>(`/api/admin/scorecard-template?kind=${kind}`, fd);
      setF((x) => ({ ...x, [kind === "logo" ? "logoPath" : "signaturePath"]: r.path }));
      toast.success(kind === "logo" ? "Logo uploaded" : "Signature uploaded");
    } catch (e) {
      toast.error("Upload failed", (e as Error).message);
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    const r = await submit(() => http.put<ScorecardTemplate>("/api/admin/scorecard-template", f), "Scorecard template updated");
    if (r) onSaved(r);
  };

  return (
    <form
      id={formId}
      className="grid gap-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Institution logo">
          <FilePicker
            maxBytes={1024 * 1024}
            label={uploading === "logo" ? "Uploading…" : f.logoPath ? "Replace logo" : "Upload logo"}
            hint="PNG/JPG up to 1 MB"
            // eslint-disable-next-line @next/next/no-img-element
            preview={f.logoPath ? <img src={`/api/files/${f.logoPath}`} alt="" className="max-h-16 mx-auto" /> : undefined}
            onFile={(file, err) => void upload("logo", file, err)}
          />
        </Field>
        <Field label="Signature image">
          <FilePicker
            maxBytes={1024 * 1024}
            label={uploading === "signature" ? "Uploading…" : f.signaturePath ? "Replace signature" : "Upload signature"}
            hint="Transparent PNG works best"
            // eslint-disable-next-line @next/next/no-img-element
            preview={f.signaturePath ? <img src={`/api/files/${f.signaturePath}`} alt="" className="max-h-16 mx-auto" /> : undefined}
            onFile={(file, err) => void upload("signature", file, err)}
          />
        </Field>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Authorised signatory (title)" required error={errors.signatoryTitle}>
          <Input value={f.signatoryTitle} maxLength={120} invalid={!!errors.signatoryTitle} onChange={(e) => setF({ ...f, signatoryTitle: e.target.value })} />
        </Field>
        <Field label="Signatory name" error={errors.signatoryName}>
          <Input value={f.signatoryName} maxLength={120} onChange={(e) => setF({ ...f, signatoryName: e.target.value })} />
        </Field>
      </div>
      <Field label="Watermark text" error={errors.watermark}>
        <Input value={f.watermark} maxLength={40} onChange={(e) => setF({ ...f, watermark: e.target.value })} />
      </Field>
      <Switch checked={f.showPercentile} onChange={(v) => setF({ ...f, showPercentile: v })} label="Show percentile (only if statistically valid)" />
      <Switch checked={f.showCategoryRank} onChange={(v) => setF({ ...f, showCategoryRank: v })} label="Show category rank" />
      {!hideSubmit && (
        <div>
          <button type="submit" className="btn btn-navy" disabled={saving || !!uploading}>
            {saving && <Spinner />} Save template
          </button>
        </div>
      )}
      {hideSubmit && saving && <Spinner />}
    </form>
  );
}
