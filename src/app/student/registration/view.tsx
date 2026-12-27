"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { useApi } from "@/hooks/use-api";
import { fmtDate, fmtDateTime, fmtDob, fmtMobile, initials } from "@/lib/format";
import { Async, Card, PageHead, Pill } from "@/components/ui";

interface Profile {
  regNo: string;
  name: string;
  email: string;
  dob: string | null;
  gender: string | null;
  category: string | null;
  fatherName: string | null;
  motherName: string | null;
  mobile: string;
  address: string | null;
  city: string | null;
  state: string | null;
  photoUrl: string | null;
  avatarColor: string | null;
  paymentStatus: string;
  registrationStatus: string;
  batch: { code: string; name: string } | null;
  plan: { name: string; examsIncluded: number; validUntil: string | null } | null;
  timeline: { label: string; at: string | null; done: boolean; note?: string | null }[];
}

export default function Registration() {
  const state = useApi<Profile>("/api/student/profile");
  return (
    <AppShell panel="student" title="My Registration">
      <PageHead
        title="Registration details"
        sub="Your registration for the NEET Model Examination series."
        actions={
          <button type="button" className="btn btn-light-navy no-print" onClick={() => window.print()}>
            <Printer /> Print acknowledgement
          </button>
        }
      />
      <Async state={state}>
        {(p) => {
          const confirmed = p.paymentStatus === "paid" && p.registrationStatus !== "rejected";
          return (
            <div className="grid lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2">
                <Card
                  title="Registration acknowledgement"
                  actions={
                    p.registrationStatus === "rejected" ? (
                      <Pill tone="rose" dot>
                        Rejected
                      </Pill>
                    ) : confirmed ? (
                      <Pill tone="green" dot>
                        {p.registrationStatus === "approved" ? "Approved" : "Confirmed"}
                      </Pill>
                    ) : (
                      <Pill tone="gold" dot>
                        Payment pending
                      </Pill>
                    )
                  }
                >
                  <div className="grid md:grid-cols-3 gap-6">
                    <dl className="kv md:col-span-2">
                      <dt>Registration No.</dt>
                      <dd>{p.regNo}</dd>
                      <dt>Candidate name</dt>
                      <dd>{p.name}</dd>
                      <dt>Date of birth</dt>
                      <dd>{fmtDob(p.dob)}</dd>
                      <dt>Gender</dt>
                      <dd>{p.gender ?? "—"}</dd>
                      <dt>Category</dt>
                      <dd>{p.category ?? "—"}</dd>
                      <dt>Father&apos;s name</dt>
                      <dd>{p.fatherName ?? "—"}</dd>
                      <dt>Mother&apos;s name</dt>
                      <dd>{p.motherName ?? "—"}</dd>
                      <dt>Email</dt>
                      <dd>{p.email}</dd>
                      <dt>Mobile</dt>
                      <dd>{fmtMobile(p.mobile)}</dd>
                      <dt>Address</dt>
                      <dd>{[p.address, p.city, p.state].filter(Boolean).join(", ")}</dd>
                    </dl>
                    <div className="text-center">
                      {p.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.photoUrl} alt="Photograph" className="mx-auto object-cover rounded-xl border border-line" style={{ width: 120, height: 146 }} />
                      ) : (
                        <span className="avatar mx-auto !rounded-xl !text-3xl" style={{ background: p.avatarColor ?? "#102D52", width: 120, height: 146 }}>
                          {initials(p.name)}
                        </span>
                      )}
                      <div className="text-sm text-ink-3 mt-2">{p.photoUrl ? "Photograph on file" : "No photograph uploaded"}</div>
                    </div>
                  </div>
                  {p.paymentStatus !== "paid" && (
                    <div className="alert alert-warn mt-6 no-print">
                      Your seat is confirmed after the fee is paid. <Link href="/payment">Pay now</Link>
                    </div>
                  )}
                </Card>
              </div>
              <div className="grid gap-6 content-start">
                <Card title={<h6>Examination enrolment</h6>}>
                  <dl className="kv" style={{ gridTemplateColumns: "110px 1fr" }}>
                    <dt>Plan</dt>
                    <dd>{p.plan?.name ?? "—"}</dd>
                    <dt>Batch</dt>
                    <dd>{p.batch ? `${p.batch.name} (${p.batch.code})` : "Not assigned yet"}</dd>
                    <dt>Exams</dt>
                    <dd>{p.plan ? `${p.plan.examsIncluded} included` : "—"}</dd>
                    <dt>Valid till</dt>
                    <dd>{p.plan?.validUntil ? fmtDate(p.plan.validUntil) : "—"}</dd>
                  </dl>
                </Card>
                <Card title={<h6>Registration timeline</h6>}>
                  <ul className="timeline">
                    {p.timeline.map((t) => (
                      <li key={t.label} className={t.done ? "t-teal" : "t-gray"}>
                        <b className={t.done ? "" : "text-ink-3"}>{t.label}</b>
                        <div className="text-sm text-ink-3">{t.done ? [t.note, t.at ? fmtDateTime(t.at) : null].filter(Boolean).join(" · ") || "Done" : "Pending"}</div>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>
            </div>
          );
        }}
      </Async>
    </AppShell>
  );
}
