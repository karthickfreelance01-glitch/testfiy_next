"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useSubmit } from "@/components/password-form";
import { useToast } from "@/components/providers";
import { Card, Field, FilePicker, Input, Spinner, Switch, Textarea } from "@/components/ui";
import { http } from "@/lib/client";

export interface Website {
  showStats: boolean;
  stats: { students: number | null; questions: number | null; exams: number | null; assessments: number | null };
  testimonials: { name: string; exam: string; review: string; photoPath: string | null; approved: boolean }[];
  social: { facebook: string; instagram: string; youtube: string; x: string; linkedin: string };
}

const STATS = [
  ["students", "Registered students"],
  ["questions", "Questions available"],
  ["exams", "Model examinations"],
  ["assessments", "Successful assessments"],
] as const;

const SOCIAL = [
  ["facebook", "Facebook"],
  ["instagram", "Instagram"],
  ["youtube", "YouTube"],
  ["x", "X (Twitter)"],
  ["linkedin", "LinkedIn"],
] as const;

/** Content of the public home page that the administrator controls. */
export function WebsiteForm({ value, onSaved }: { value: Website; onSaved: (v: Website) => void }) {
  const toast = useToast();
  const { errors, saving, submit } = useSubmit();
  const [f, setF] = useState(value);

  const patch = (i: number, change: Partial<Website["testimonials"][number]>) =>
    setF((x) => ({ ...x, testimonials: x.testimonials.map((t, n) => (n === i ? { ...t, ...change } : t)) }));

  const upload = async (i: number, file: File | null, error?: string) => {
    if (!file) return toast.error("Photo not added", error);
    const body = new FormData();
    body.append("file", file);
    try {
      const r = await http.post<{ path: string }>("/api/admin/settings/branding?kind=testimonial", body);
      patch(i, { photoPath: r.path });
    } catch (e) {
      toast.error("Upload failed", (e as Error).message);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const v = await submit(() => http.put<Website>("/api/admin/settings/website", f), "Website content saved");
    if (v) onSaved(v);
  };

  return (
    <form onSubmit={save} noValidate className="grid gap-6 max-w-3xl">
      <Card title="Statistics on the home page">
        <Switch label="Show the statistics section" checked={f.showStats} onChange={(v) => setF({ ...f, showStats: v })} />
        <p className="form-text mb-4">Leave a box empty to show the live count from the database.</p>
        <div className="grid sm:grid-cols-2 gap-4">
          {STATS.map(([key, label]) => (
            <Field key={key} label={label} error={errors[`stats.${key}`]}>
              <Input
                type="number"
                min={0}
                placeholder="Live count"
                value={f.stats[key] ?? ""}
                onChange={(e) => setF({ ...f, stats: { ...f.stats, [key]: e.target.value === "" ? null : Number(e.target.value) } })}
              />
            </Field>
          ))}
        </div>
      </Card>

      <Card
        title="Student testimonials"
        actions={
          <button
            type="button"
            className="btn btn-light-navy btn-sm"
            disabled={f.testimonials.length >= 30}
            onClick={() => setF({ ...f, testimonials: [...f.testimonials, { name: "", exam: "", review: "", photoPath: null, approved: false }] })}
          >
            <Plus /> Add
          </button>
        }
      >
        <p className="form-text mb-4">Add only real reviews that the student has agreed to publish. The section stays hidden until one is approved.</p>
        {!f.testimonials.length && <p className="text-sm text-ink-3">No testimonial yet.</p>}
        <div className="grid gap-6">
          {f.testimonials.map((t, i) => (
            <div key={i} className="border border-line rounded-xl p-4 grid sm:grid-cols-2 gap-4">
              <Field label="Student name" required error={errors[`testimonials.${i}.name`]}>
                <Input value={t.name} maxLength={80} onChange={(e) => patch(i, { name: e.target.value })} />
              </Field>
              <Field label="Examination">
                <Input value={t.exam} maxLength={120} onChange={(e) => patch(i, { exam: e.target.value })} />
              </Field>
              <Field label="Review" required error={errors[`testimonials.${i}.review`]} className="sm:col-span-2">
                <Textarea rows={3} maxLength={600} value={t.review} onChange={(e) => patch(i, { review: e.target.value })} />
              </Field>
              <div className="sm:col-span-2">
                <FilePicker
                  maxBytes={2 * 1024 * 1024}
                  label={t.photoPath ? "Change photo" : "Add photo (only with permission)"}
                  onFile={(file, error) => void upload(i, file, error)}
                  // eslint-disable-next-line @next/next/no-img-element
                  preview={t.photoPath ? <img src={`/api/files/${t.photoPath}`} alt="" className="w-16 h-16 rounded-full object-cover mx-auto" /> : undefined}
                />
              </div>
              <div className="sm:col-span-2 flex justify-between items-center gap-3 flex-wrap">
                <Switch label="Approved for the website" checked={t.approved} onChange={(v) => patch(i, { approved: v })} />
                <button type="button" className="btn btn-ghost-rose btn-sm" onClick={() => setF({ ...f, testimonials: f.testimonials.filter((_, n) => n !== i) })}>
                  <Trash2 /> Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Social media links">
        <div className="grid sm:grid-cols-2 gap-4">
          {SOCIAL.map(([key, label]) => (
            <Field key={key} label={label} error={errors[`social.${key}`]}>
              <Input type="url" value={f.social[key]} placeholder="https://" onChange={(e) => setF({ ...f, social: { ...f.social, [key]: e.target.value.trim() } })} />
            </Field>
          ))}
        </div>
      </Card>

      <div>
        <button className="btn btn-navy" disabled={saving}>
          {saving ? <Spinner /> : null} Save website content
        </button>
      </div>
    </form>
  );
}
