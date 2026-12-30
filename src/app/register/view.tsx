"use client";

import { ArrowLeft, ArrowRight, BookCheck, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, User, UserRound, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useApi, useAction } from "@/hooks/use-api";
import { formBody, http, type ApiClientError } from "@/lib/client";
import { fmtDate, inr } from "@/lib/format";
import { splitGst } from "@/lib/gst";
import { useAuth, useToast } from "@/components/providers";
import { Brand, Field, FilePicker, FormError, Input, Progress, Select, Textarea } from "@/components/ui";

interface Options {
  plans: { id: number; code: string; name: string; price: number; examsIncluded: number }[];
  sessions: { id: number; exam: { title: string }; batch: { name: string }; scheduledDate: string }[];
  institution: { shortName: string; tagline: string; logoUrl: string | null };
  genders: string[];
  categories: string[];
  states: string[];
}

const PHOTO_MAX = 200 * 1024;

function strength(v: string) {
  let s = 0;
  if (v.length >= 8) s++;
  if (/[A-Z]/.test(v)) s++;
  if (/[0-9]/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v)) s++;
  return [
    [0, "", "Use letters, numbers and a symbol"],
    [25, "!bg-rose", "Weak"],
    [50, "!bg-gold", "Fair"],
    [75, "!bg-navy-500", "Good"],
    [100, "!bg-green", "Strong"],
  ][s] as [number, string, string];
}

export default function RegisterView() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { refresh } = useAuth();
  const { data: opts } = useApi<Options>("/api/public/register-options");
  const { run, busy } = useAction();
  const [showPw, setShowPw] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [f, setF] = useState({
    name: "", dob: "", gender: "", category: "", nationality: "Indian", fatherName: "", motherName: "", email: "", mobile: "",
    state: "", city: "", address: "", planCode: params.get("plan") ?? "series", preferredSessionId: params.get("session") ?? "",
    password: "", confirmPassword: "", agree: false,
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  useEffect(() => {
    if (!photo) return setPhotoUrl(null);
    const u = URL.createObjectURL(photo);
    setPhotoUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const plan = opts?.plans.find((p) => p.code === f.planCode) ?? opts?.plans[0];
  const gst = useMemo(() => splitGst(plan?.price ?? 0), [plan]);
  const [pct, barClass, pwText] = strength(f.password);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!photo) errs.photo = "Upload a passport-size photograph.";
    if (!f.agree) errs.agree = "Accept the terms to continue.";
    if (f.password && f.password !== f.confirmPassword) errs.confirmPassword = "Passwords do not match.";
    setErrors(errs);
    setFormError(null);
    if (Object.keys(errs).length) return;
    await run("submit", async () => {
      try {
        const body = { ...f, preferredSessionId: f.preferredSessionId ? Number(f.preferredSessionId) : undefined };
        const r = await http.post<{ regNo: string; redirect: string }>("/api/auth/register", formBody(body, { photo }));
        toast.success("Registration saved", `Registration No. ${r.regNo} generated. Continue to payment.`);
        await refresh();
        router.push(r.redirect || "/payment");
      } catch (err) {
        const ae = err as ApiClientError;
        setErrors(ae.fields ?? {});
        setFormError(ae.message);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  };

  return (
    <div className="min-h-screen bg-bg">
      <nav className="site-nav py-2">
        <div className="container-x flex items-center justify-between">
          <Brand name={opts?.institution.shortName ?? "TESTIFY"} sub={opts?.institution.tagline ?? "Learn. Practice. Achieve."} logoUrl={opts?.institution.logoUrl} />
          <div className="flex gap-2 items-center">
            <span className="text-ink-3 text-sm hidden sm:inline">Already registered?</span>
            <Link href="/student" className="btn btn-ghost btn-sm">
              Login
            </Link>
          </div>
        </div>
      </nav>

      <div className="container-x py-10 max-w-6xl">
        <div className="stepper">
          <div className="s active">
            <b>1</b> Registration
          </div>
          <div className="bar" />
          <div className="s">
            <b>2</b> Payment
          </div>
          <div className="bar" />
          <div className="s">
            <b>3</b> Confirmation
          </div>
          <div className="bar" />
          <div className="s">
            <b>4</b> Activate account
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <form className="card-x lg:col-span-2" onSubmit={submit} noValidate>
            <div className="card-x-head">
              <div>
                <h5>Student registration form</h5>
                <small className="text-ink-3">
                  Fields marked <span className="text-rose">*</span> are required. Enter details exactly as in your Class X certificate.
                </small>
              </div>
            </div>
            <div className="card-x-body !pt-2">
              <FormError message={formError} />
              <div className="form-section">
                <User className="w-4 h-4" /> Personal details
              </div>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="md:col-span-2 grid sm:grid-cols-2 gap-4">
                  <Field label="Student name" required error={errors.name} className="sm:col-span-2">
                    <Input value={f.name} onChange={set("name")} placeholder="As per Class X certificate" invalid={!!errors.name} />
                  </Field>
                  <Field label="Date of birth" required error={errors.dob}>
                    <Input type="date" value={f.dob} onChange={set("dob")} invalid={!!errors.dob} />
                  </Field>
                  <Field label="Gender" required error={errors.gender}>
                    <Select value={f.gender} onChange={set("gender")} invalid={!!errors.gender}>
                      <option value="">Select</option>
                      {opts?.genders.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Category" required error={errors.category}>
                    <Select value={f.category} onChange={set("category")} invalid={!!errors.category}>
                      <option value="">Select category</option>
                      {opts?.categories.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Nationality" error={errors.nationality}>
                    <Input value={f.nationality} onChange={set("nationality")} />
                  </Field>
                </div>
                <Field label="Profile photograph" required error={errors.photo}>
                  <FilePicker
                    maxBytes={PHOTO_MAX}
                    onFile={(file, err) => {
                      setPhoto(file);
                      setErrors((e) => ({ ...e, photo: err ?? "" }));
                    }}
                    label="Upload photo"
                    hint={
                      <>
                        JPG/PNG · max 200 KB
                        <br />
                        Passport size, white background
                      </>
                    }
                    preview={
                      // eslint-disable-next-line @next/next/no-img-element
                      photoUrl ? <img src={photoUrl} alt="Preview" className="upload-preview" /> : <div className="upload-preview"><UserRound className="w-8 h-8" /></div>
                    }
                  />
                </Field>
              </div>

              <div className="form-section">
                <Users className="w-4 h-4" /> Parent details
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Father's name" required error={errors.fatherName}>
                  <Input value={f.fatherName} onChange={set("fatherName")} invalid={!!errors.fatherName} />
                </Field>
                <Field label="Mother's name" required error={errors.motherName}>
                  <Input value={f.motherName} onChange={set("motherName")} invalid={!!errors.motherName} />
                </Field>
              </div>

              <div className="form-section">
                <Phone className="w-4 h-4" /> Contact & address
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Email address" required error={errors.email} hint="Your activation link and invoice will be sent here.">
                  <div className="input-group">
                    <span className="input-group-text">
                      <Mail className="w-4 h-4" />
                    </span>
                    <Input type="email" value={f.email} onChange={set("email")} placeholder="student@example.com" invalid={!!errors.email} autoComplete="email" />
                  </div>
                </Field>
                <Field label="Mobile number" required error={errors.mobile}>
                  <div className="input-group">
                    <span className="input-group-text">+91</span>
                    <Input value={f.mobile} onChange={(e) => setF((s) => ({ ...s, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) }))} inputMode="numeric" placeholder="10-digit mobile" invalid={!!errors.mobile} />
                  </div>
                </Field>
                <Field label="State" required error={errors.state}>
                  <Select value={f.state} onChange={set("state")} invalid={!!errors.state}>
                    <option value="">Select state</option>
                    {opts?.states.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="City" required error={errors.city}>
                  <Input value={f.city} onChange={set("city")} invalid={!!errors.city} />
                </Field>
                <Field label="Address" required error={errors.address} className="md:col-span-2">
                  <Textarea rows={2} value={f.address} onChange={set("address")} placeholder="House no., street, area, PIN code" invalid={!!errors.address} />
                </Field>
              </div>

              <div className="form-section">
                <BookCheck className="w-4 h-4" /> Examination preference
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Fee plan" required error={errors.planCode}>
                  <Select value={f.planCode} onChange={set("planCode")} invalid={!!errors.planCode}>
                    {opts?.plans.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name} — {inr(p.price)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Preferred examination" error={errors.preferredSessionId}>
                  <Select value={f.preferredSessionId} onChange={set("preferredSessionId")} invalid={!!errors.preferredSessionId}>
                    <option value="">No preference — assign me a batch</option>
                    {opts?.sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.exam.title} — {s.batch.name} — {fmtDate(s.scheduledDate)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="form-section">
                <Lock className="w-4 h-4" /> Account security
              </div>
              <div className="grid md:grid-cols-2 gap-4">
                <Field label="Password" required error={errors.password}>
                  <div className="flex gap-2">
                    <Input type={showPw ? "text" : "password"} value={f.password} onChange={set("password")} placeholder="Minimum 8 characters" invalid={!!errors.password} autoComplete="new-password" />
                    <button type="button" className="btn btn-ghost btn-icon shrink-0" onClick={() => setShowPw((v) => !v)} aria-label="Show password">
                      {showPw ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                  <Progress value={pct} barClass={barClass} className="mt-2" height={5} />
                  <small className="text-ink-3">{pwText}</small>
                </Field>
                <Field label="Confirm password" required error={errors.confirmPassword}>
                  <Input type="password" value={f.confirmPassword} onChange={set("confirmPassword")} invalid={!!errors.confirmPassword} autoComplete="new-password" />
                </Field>
              </div>

              <label className="form-check mt-6">
                <input type="checkbox" className="form-check-input" checked={f.agree} onChange={(e) => setF((s) => ({ ...s, agree: e.target.checked }))} />
                <span className="text-sm">
                  I confirm the details above are correct and accept the <Link href="/policies#terms" target="_blank">terms</Link>, <Link href="/policies#refund" target="_blank">refund policy</Link> and examination rules. I understand this is an independent model examination, not the official NEET (UG).
                </span>
              </label>
              {errors.agree && <div className="invalid-feedback">{errors.agree}</div>}
            </div>
            <div className="card-x-body border-t border-line flex justify-between items-center flex-wrap gap-2">
              <Link href="/" className="btn btn-ghost">
                <ArrowLeft /> Back
              </Link>
              <button className="btn btn-navy btn-lg" disabled={!!busy}>
                {busy ? "Saving…" : "Save & continue to payment"} <ArrowRight />
              </button>
            </div>
          </form>

          {/* Both cards stick together, and only on screens tall enough to show them both. */}
          <div className="grid gap-6 content-start self-start [@media(min-width:1024px)_and_(min-height:820px)]:sticky [@media(min-width:1024px)_and_(min-height:820px)]:top-24">
            <div className="card-x">
              <div className="card-x-head">
                <h6>Order summary</h6>
              </div>
              <div className="card-x-body">
                <div className="flex justify-between mb-2 text-sm">
                  <span className="text-ink-2">{plan?.name ?? "—"}</span>
                  <b>{inr(gst.taxable, 2)}</b>
                </div>
                <div className="flex justify-between mb-2 text-sm">
                  <span className="text-ink-2">GST (18%)</span>
                  <b>{inr(gst.gst, 2)}</b>
                </div>
                <hr className="border-line my-3" />
                <div className="flex justify-between items-center">
                  <span className="font-bold">Total payable</span>
                  <span className="font-head font-extrabold text-2xl text-navy-800">{inr(plan?.price ?? 0)}</span>
                </div>
                <div className="bg-bg rounded-xl p-3 mt-4 text-sm text-ink-2 flex gap-2">
                  <ShieldCheck className="w-4 h-4 text-teal shrink-0 mt-0.5" /> Pay online by UPI, cards, net banking or wallets. Your payment is checked on our server before your exam access is turned on.
                </div>
              </div>
            </div>
            <div className="card-x card-x-body">
              <h6 className="mb-4">After you register</h6>
              <ul className="timeline">
                <li className="t-teal">
                  <b>Registration number</b>
                  <div className="text-ink-3 text-sm">Generated as soon as you submit</div>
                </li>
                <li>
                  <b>Secure payment</b>
                  <div className="text-ink-3 text-sm">Online checkout</div>
                </li>
                <li className="t-gold">
                  <b>Invoice & confirmation</b>
                  <div className="text-ink-3 text-sm">Invoice sent to your email</div>
                </li>
                <li className="t-rose">
                  <b>Activation email</b>
                  <div className="text-ink-3 text-sm">Link to set your password and log in</div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
