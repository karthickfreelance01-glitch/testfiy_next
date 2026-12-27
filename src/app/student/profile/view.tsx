"use client";

import { Camera } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { useAction, useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { PasswordForm, useSubmit } from "@/components/password-form";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { useAuth, useToast } from "@/components/providers";
import { Async, Avatar, Field, Input, Pill, Select, Spinner, StatusPill, Tabs, Textarea } from "@/components/ui";
import { CATEGORY_OPTIONS, GENDER_OPTIONS, STATE_OPTIONS } from "@/validations/auth";

interface Profile {
  regNo: string;
  name: string;
  email: string;
  avatarColor: string | null;
  status: string;
  lastLoginAt: string | null;
  dob: string | null;
  gender: string | null;
  category: string | null;
  fatherName: string | null;
  motherName: string | null;
  mobile: string;
  state: string | null;
  city: string | null;
  address: string | null;
  photoUrl: string | null;
  batch: { code: string; name: string } | null;
  plan: { name: string } | null;
  createdAt: string;
}
type TabKey = "personal" | "contact" | "security";
const PHOTO_MAX = 200 * 1024;

export default function ProfileView() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = (params.get("tab") as TabKey) || "personal";
  const [tab, setTab] = useState<TabKey>(["personal", "contact", "security"].includes(initial) ? initial : "personal");
  const state = useApi<Profile>("/api/student/profile");
  const toast = useToast();
  const { refresh } = useAuth();
  const fileRef = useRef<HTMLInputElement>(null);
  const { run, busy } = useAction();

  const changeTab = (k: TabKey) => {
    setTab(k);
    router.replace(`/student/profile?tab=${k}`, { scroll: false });
  };

  const uploadPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) return toast.error("Unsupported file", "Upload a JPG or PNG photograph.");
    if (file.size > PHOTO_MAX) return toast.error("File too large", "The photograph must be 200 KB or smaller.");
    void run("photo", async () => {
      const fd = new FormData();
      fd.append("photo", file);
      try {
        const res = await http.post<{ photoUrl: string }>("/api/student/profile/photo", fd);
        state.setData((p) => (p ? { ...p, photoUrl: res.photoUrl } : p));
        toast.success("Photograph updated");
        void refresh();
      } catch (e) {
        toast.error("Upload failed", (e as Error).message);
      } finally {
        if (fileRef.current) fileRef.current.value = "";
      }
    });
  };

  return (
    <AppShell panel="student" title="My Profile">
      <Async state={state}>
        {(p) => (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="card-x text-center p-6 h-fit">
              <div className="flex justify-center mb-4">
                <Avatar name={p.name} src={p.photoUrl} color={p.avatarColor} size="xl" />
              </div>
              <h5>{p.name}</h5>
              <div className="text-ink-3 text-sm mb-4">{p.regNo}</div>
              <div className="flex justify-center gap-2 mb-6 flex-wrap">
                <StatusPill status={p.status} />
                {p.batch && <Pill tone="navy">{p.batch.name}</Pill>}
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => uploadPhoto(e.target.files?.[0])} />
              <button type="button" className="btn btn-light-navy btn-sm w-full" disabled={busy === "photo"} onClick={() => fileRef.current?.click()}>
                {busy === "photo" ? <Spinner /> : <Camera />} Change photograph
              </button>
              <small className="block text-ink-3 mt-2">JPG or PNG, up to 200 KB</small>
              <hr className="my-5 border-line" />
              <dl className="kv text-left" style={{ gridTemplateColumns: "110px 1fr" }}>
                <dt>Registered</dt>
                <dd>{fmtDate(p.createdAt)}</dd>
                <dt>Plan</dt>
                <dd>{p.plan?.name ?? "—"}</dd>
                <dt>Last login</dt>
                <dd>{p.lastLoginAt ? fmtDateTime(p.lastLoginAt) : "—"}</dd>
              </dl>
            </div>
            <div className="lg:col-span-2 card-x">
              <Tabs
                className="px-4"
                value={tab}
                onChange={changeTab}
                tabs={[
                  { key: "personal", label: "Personal details" },
                  { key: "contact", label: "Contact & address" },
                  { key: "security", label: "Security" },
                ]}
              />
              <div className="card-x-body">
                {tab === "personal" && <PersonalForm p={p} onSaved={(np) => state.setData(() => np)} />}
                {tab === "contact" && (
                  <ContactForm
                    p={p}
                    onSaved={(np) => {
                      state.setData(() => np);
                      void refresh();
                    }}
                  />
                )}
                {tab === "security" && <PasswordForm />}
              </div>
            </div>
          </div>
        )}
      </Async>
    </AppShell>
  );
}

function PersonalForm({ p, onSaved }: { p: Profile; onSaved: (p: Profile) => void }) {
  const [f, setF] = useState({ gender: p.gender ?? "", category: p.category ?? "", fatherName: p.fatherName ?? "", motherName: p.motherName ?? "" });
  const { errors, saving, submit } = useSubmit();
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await submit(() => http.patch<Profile>("/api/student/profile", { section: "personal", ...f }), "Profile updated successfully");
    if (r) onSaved(r);
  };
  return (
    <form onSubmit={onSubmit} noValidate className="grid md:grid-cols-2 gap-4">
      <Field label="Student name" hint="Contact support to change your name">
        <Input value={p.name} readOnly />
      </Field>
      <Field label="Date of birth">
        <Input type="date" value={p.dob ?? ""} readOnly />
      </Field>
      <Field label="Gender" required error={errors.gender}>
        <Select value={f.gender} invalid={!!errors.gender} onChange={(e) => setF({ ...f, gender: e.target.value })}>
          <option value="">Select</option>
          {GENDER_OPTIONS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Select>
      </Field>
      <Field label="Category" required error={errors.category}>
        <Select value={f.category} invalid={!!errors.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          <option value="">Select</option>
          {CATEGORY_OPTIONS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </Select>
      </Field>
      <Field label="Father's name" required error={errors.fatherName}>
        <Input value={f.fatherName} maxLength={150} invalid={!!errors.fatherName} onChange={(e) => setF({ ...f, fatherName: e.target.value })} />
      </Field>
      <Field label="Mother's name" required error={errors.motherName}>
        <Input value={f.motherName} maxLength={150} invalid={!!errors.motherName} onChange={(e) => setF({ ...f, motherName: e.target.value })} />
      </Field>
      <div className="md:col-span-2 text-right">
        <button className="btn btn-navy" disabled={saving}>
          {saving && <Spinner />} Save changes
        </button>
      </div>
    </form>
  );
}

function ContactForm({ p, onSaved }: { p: Profile; onSaved: (p: Profile) => void }) {
  const [f, setF] = useState({ email: p.email, mobile: p.mobile, state: p.state ?? "", city: p.city ?? "", address: p.address ?? "" });
  const { errors, saving, submit } = useSubmit();
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const r = await submit(() => http.patch<Profile>("/api/student/profile", { section: "contact", ...f }), "Contact details updated");
    if (r) onSaved(r);
  };
  return (
    <form onSubmit={onSubmit} noValidate className="grid md:grid-cols-2 gap-4">
      <Field label="Email" required error={errors.email}>
        <Input type="email" value={f.email} invalid={!!errors.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </Field>
      <Field label="Mobile" required error={errors.mobile}>
        <Input inputMode="numeric" maxLength={10} value={f.mobile} invalid={!!errors.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value.replace(/\D/g, "") })} />
      </Field>
      <Field label="State" required error={errors.state}>
        <Select value={f.state} invalid={!!errors.state} onChange={(e) => setF({ ...f, state: e.target.value })}>
          <option value="">Select</option>
          {STATE_OPTIONS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </Field>
      <Field label="City" required error={errors.city}>
        <Input value={f.city} maxLength={80} invalid={!!errors.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
      </Field>
      <Field label="Address" required error={errors.address} className="md:col-span-2">
        <Textarea rows={3} maxLength={500} value={f.address} invalid={!!errors.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
      </Field>
      <div className="md:col-span-2 text-right">
        <button className="btn btn-navy" disabled={saving}>
          {saving && <Spinner />} Save changes
        </button>
      </div>
    </form>
  );
}
