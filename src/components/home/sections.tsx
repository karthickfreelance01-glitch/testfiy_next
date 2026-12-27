"use client";

import {
  ArrowRight, Award, BadgeCheck, Bell, BookOpen, CalendarDays, ChartNoAxesCombined, ChevronDown, CircleCheckBig, Clock, ClipboardList, CloudUpload,
  Download, Eye, Headphones, ListOrdered, Lock, MapPin, Mail, MonitorCheck, Phone, Radio, Send, ShieldCheck, Table, Target, Timer, Trophy, UserPlus, Users, Zap,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useAction } from "@/hooks/use-api";
import { http, type ApiClientError } from "@/lib/client";
import { fmtClock, inr } from "@/lib/format";
import { scrollToHash } from "@/lib/scroll";
import { useToast } from "@/components/providers";
import type { Institution } from "@/components/site";
import { ErrorState, Field, Input, Modal, Pill, Progress, Textarea } from "@/components/ui";
import { Counter, Reveal, Stagger, StaggerItem, TiltCard } from "./motion";
import { formatDuration, pad, phaseOf, type Plan, type UpSession } from "./types";

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <Reveal className="hx-head">
      <span className="hx-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
    </Reveal>
  );
}

/* ============================================================ exams */
const PHASE_LABEL = { live: "Ongoing", upcoming: "Upcoming", ended: "Completed" } as const;

export function ExamsSection({ sessions, loading, error, onRetry }: { sessions: UpSession[]; loading: boolean; error: boolean; onRetry: () => void }) {
  const [detail, setDetail] = useState<UpSession | null>(null);
  return (
    <section className="hx-section alt" id="exams">
      <div className="container-x">
        <SectionHead eyebrow="Examination Calendar" title="Upcoming model examinations" text="Each examination is conducted live for its assigned batch. Register early. Seats per batch are limited." />
        <Reveal className="flex flex-wrap justify-center gap-2 mb-8">
          <Pill tone="teal" dot>
            Upcoming
          </Pill>
          <Pill live>Ongoing</Pill>
          <Pill tone="gray" dot>
            Completed
          </Pill>
        </Reveal>

        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ex-skel" />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={null} onRetry={onRetry} />
        ) : sessions.length === 0 ? (
          <p className="text-center text-ink-3">The examination calendar will be announced soon.</p>
        ) : (
          <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sessions.map((s) => (
              <StaggerItem key={s.id}>
                <ExamCard s={s} onDetails={() => setDetail(s)} />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </div>
      {detail && <ExamDetails s={detail} onClose={() => setDetail(null)} />}
    </section>
  );
}

function RegistrationPill({ s }: { s: UpSession }) {
  const phase = phaseOf(s);
  if (phase === "live") return <Pill live>Live now</Pill>;
  if (phase === "ended")
    return (
      <Pill tone="gray" dot>
        Completed
      </Pill>
    );
  return s.registrationOpen ? (
    <Pill tone="teal" dot>
      Registrations open
    </Pill>
  ) : (
    <Pill tone="gold" dot>
      Opening soon
    </Pill>
  );
}

function ExamCard({ s, onDetails }: { s: UpSession; onDetails: () => void }) {
  const d = new Date(`${s.scheduledDate}T00:00:00`);
  const phase = phaseOf(s);
  const filled = s.batch.capacity ? Math.round((s.batch.enrolled / s.batch.capacity) * 100) : 0;
  return (
    <TiltCard>
      <div className={`ex-card is-${phase}`}>
        <div className="flex gap-4 items-start">
          <div className="ex-date">
            <div className="d">{pad(d.getDate())}</div>
            <div className="m">{d.toLocaleDateString("en-IN", { month: "short" })}</div>
          </div>
          <div className="min-w-0">
            <RegistrationPill s={s} />
            <h5 className="mt-2 mb-0 text-[1.05rem] text-navy-800">{s.exam.title}</h5>
            <small className="text-ink-3">
              {s.batch.name} · {PHASE_LABEL[phase]}
              {s.exam.syllabus ? ` · ${s.exam.syllabus}` : ""}
            </small>
          </div>
        </div>

        <div className="ex-facts">
          <div className="ex-fact">
            Start time
            <b>
              <Clock /> {fmtClock(s.startTime)} IST
            </b>
          </div>
          <div className="ex-fact">
            Duration
            <b>
              <Timer /> {formatDuration(s.exam.durationMinutes)}
            </b>
          </div>
          <div className="ex-fact">
            Maximum marks
            <b>
              <Award /> {s.exam.totalMarks}
            </b>
          </div>
          <div className="ex-fact">
            Total questions
            <b>
              <ListOrdered /> {s.exam.totalQuestions}
            </b>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-3 mb-2">
          <span className="inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" /> {s.batch.enrolled} / {s.batch.capacity} seats filled
          </span>
          <b className="text-navy-800">{filled}%</b>
        </div>
        <Progress value={filled} className="mb-5" height={7} />

        <div className="flex gap-2 mt-auto">
          <button type="button" className="btn btn-glass flex-1" onClick={onDetails}>
            <Eye /> View Details
          </button>
          {phase === "ended" ? null : s.registrationOpen ? (
            <Link href={`/register?session=${s.id}`} className="btn btn-hx flex-1">
              Register Now
            </Link>
          ) : (
            <a href="#contact" className="btn btn-light-navy flex-1" onClick={(e) => scrollToHash(e, "#contact")}>
              <Bell /> Notify me
            </a>
          )}
        </div>
      </div>
    </TiltCard>
  );
}

function ExamDetails({ s, onClose }: { s: UpSession; onClose: () => void }) {
  const d = new Date(`${s.scheduledDate}T00:00:00`);
  const phase = phaseOf(s);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={s.exam.title}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          {phase !== "ended" && s.registrationOpen && (
            <Link href={`/register?session=${s.id}`} className="btn btn-hx">
              Register Now <ArrowRight />
            </Link>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <RegistrationPill s={s} />
        <span className="text-sm text-ink-2 inline-flex items-center gap-1.5">
          <CalendarDays className="w-4 h-4" />
          {d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </span>
        <span className="text-sm text-ink-2 inline-flex items-center gap-1.5">
          <Clock className="w-4 h-4" /> {fmtClock(s.startTime)} – {fmtClock(s.endTime)} IST
        </span>
      </div>
      <div className="grid sm:grid-cols-2 gap-3 mb-5 text-sm">
        <div className="ex-fact">
          Batch
          <b>{s.batch.name}</b>
        </div>
        <div className="ex-fact">
          Duration
          <b>{formatDuration(s.exam.durationMinutes)}</b>
        </div>
        <div className="ex-fact">
          Marking scheme
          <b>
            +{s.exam.positiveMarks} / −{s.exam.negativeMarks}
          </b>
        </div>
        <div className="ex-fact">
          Seats
          <b>
            {s.batch.enrolled} / {s.batch.capacity}
          </b>
        </div>
      </div>
      {s.exam.syllabus && <p className="text-sm text-ink-2 mb-4">Syllabus: {s.exam.syllabus}</p>}
      <div className="table-wrap">
        <table className="table-x">
          <thead>
            <tr>
              <th>Subject</th>
              <th className="!text-center">Questions</th>
              <th className="!text-center">Marks</th>
            </tr>
          </thead>
          <tbody>
            {s.exam.subjects.map((x) => (
              <tr key={x.code}>
                <td className="t-strong">{x.name}</td>
                <td className="text-center">{x.questionCount}</td>
                <td className="text-center">{x.questionCount * s.exam.positiveMarks}</td>
              </tr>
            ))}
            <tr>
              <td className="t-strong">Total</td>
              <td className="text-center t-strong">{s.exam.totalQuestions}</td>
              <td className="text-center t-strong">{s.exam.totalMarks}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

/* ============================================================ rules */
export function RulesSection({ next }: { next?: UpSession }) {
  const subjects = next?.exam.subjects.length
    ? next.exam.subjects
    : [
        { code: "PHY", name: "Physics", questionCount: 45 },
        { code: "CHE", name: "Chemistry", questionCount: 45 },
        { code: "BOT", name: "Biology (Botany)", questionCount: 45 },
        { code: "ZOO", name: "Biology (Zoology)", questionCount: 45 },
      ];
  const pos = next?.exam.positiveMarks ?? 4;
  const neg = next?.exam.negativeMarks ?? 1;
  return (
    <section className="hx-section" id="rules">
      <div className="container-x grid lg:grid-cols-2 gap-12 items-start">
        <Reveal>
          <span className="hx-eyebrow">Examination Rules</span>
          <h2 className="font-extrabold text-3xl mb-3 text-navy-800">Instructions for candidates</h2>
          <p className="text-ink-2 mb-6">Read these instructions carefully before the examination. Each rule applies to every model examination in the series.</p>
          <ol className="rules">
            <li>The examination becomes available only when the administrator starts it for your batch.</li>
            <li>The timer runs on the server. Refreshing the page or closing the browser does not stop or reset it.</li>
            <li>
              Every correct answer earns +{pos} marks, every incorrect answer −{neg} mark. Unanswered questions score 0.
            </li>
            <li>Answers are saved automatically. You can move between questions and mark them for review.</li>
            <li>If your connection drops, log in again and continue. Your saved answers are kept.</li>
            <li>When the administrator stops or ends the exam, answering is locked. Your dashboard stays available.</li>
            <li>You can submit only once. Submitted answers cannot be changed.</li>
          </ol>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rs-card">
            <div className="rs-head">
              <h5 className="flex items-center gap-2">
                <Table className="w-4 h-4" /> Examination pattern
              </h5>
              <small>NEET (UG) format</small>
            </div>
            <div className="table-wrap">
              <table className="table-x">
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th className="!text-center">Questions</th>
                    <th className="!text-center">Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.map((s) => (
                    <tr key={s.code}>
                      <td className="t-strong">{s.name}</td>
                      <td className="text-center">{s.questionCount}</td>
                      <td className="text-center">{s.questionCount * pos}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="t-strong">Total</td>
                    <td className="text-center t-strong">{next?.exam.totalQuestions ?? 180}</td>
                    <td className="text-center t-strong">{next?.exam.totalMarks ?? 720}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="px-6 py-4 border-t border-line flex flex-wrap gap-6 text-sm">
              <span>
                <b>{next?.exam.durationMinutes ?? 200} minutes</b>
              </span>
              <span>
                <b className="text-green">+{pos}</b> correct
              </span>
              <span>
                <b className="text-rose">−{neg}</b> incorrect
              </span>
              <span>English</span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ========================================================== features */
const FEATURES: { icon: LucideIcon; c1: string; c2: string; title: string; text: string }[] = [
  { icon: Radio, c1: "#e2445c", c2: "#b3243b", title: "Live NEET Model Examinations", text: "The administrator starts, stops and ends each batch in real time, so every student begins together." },
  { icon: MonitorCheck, c1: "#2457a6", c2: "#102d62", title: "Real Examination Environment", text: "A distraction-free exam hall with question palette, review marking and subject sections, just like the real paper." },
  { icon: Timer, c1: "#13b5a5", c2: "#0b7f75", title: "Server-Controlled Timer", text: "The server keeps the official time. A browser refresh or a slow device does not change it." },
  { icon: CloudUpload, c1: "#16a34a", c2: "#0f7a37", title: "Automatic Answer Saving", text: "Each answer saves as soon as you choose it. After a dropped connection you continue where you stopped." },
  { icon: Zap, c1: "#f3a712", c2: "#c98500", title: "Instant Result Evaluation", text: "Marks are calculated with negative marking the moment the examination ends." },
  { icon: Trophy, c1: "#7c3aed", c2: "#5521b5", title: "All India Ranking", text: "See your batch rank and overall rank, with an NTA-style percentile." },
  { icon: ChartNoAxesCombined, c1: "#2457a6", c2: "#13b5a5", title: "Detailed Performance Analysis", text: "Subject-wise marks, accuracy, correct, incorrect and unattempted counts at a glance." },
  { icon: BadgeCheck, c1: "#102d62", c2: "#2457a6", title: "Downloadable Scorecards", text: "An A4 scorecard with your photograph, a unique number and a QR code anyone can verify." },
];

export function FeaturesSection() {
  return (
    <section className="hx-section alt" id="features">
      <div className="container-x">
        <SectionHead eyebrow="Why students choose us" title="Built like the real examination" text="The exam engine controls access, timing and evaluation on the server." />
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {FEATURES.map((f) => (
            <StaggerItem key={f.title}>
              <TiltCard max={5}>
                <div className="fx-card" style={{ "--c1": f.c1, "--c2": f.c2, "--fx": `${f.c1}26` } as CSSProperties}>
                  <div className="fx-icon">
                    <f.icon />
                  </div>
                  <h5>{f.title}</h5>
                  <p>{f.text}</p>
                </div>
              </TiltCard>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* ========================================================== timeline */
const STEPS: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: UserPlus, title: "Register for the examination", text: "Fill in your details, upload a photograph and pay the fee securely online." },
  { icon: ClipboardList, title: "Select an available examination", text: "Choose the model examination for your batch from your dashboard." },
  { icon: BookOpen, title: "Read the examination instructions", text: "Go through the rules, marking scheme and question palette before you begin." },
  { icon: Radio, title: "Attend the live examination", text: "Start when the administrator goes live. The server timer and auto-save keep you safe." },
  { icon: Send, title: "Submit your answers", text: "Review marked questions, then submit once. Submitted answers cannot be changed." },
  { icon: Trophy, title: "View instant results and ranking", text: "See subject-wise marks, ranks and download your NEET-style scorecard." },
];

export function TimelineSection() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const items = root.querySelectorAll<HTMLElement>(".tl-item");
    const fill = root.querySelector<HTMLElement>(".tl-fill");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      items.forEach((i) => i.classList.add("is-active"));
      if (fill) fill.style.transform = "scaleY(1)";
      return;
    }
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        gsap.to(".tl-fill", { scaleY: 1, ease: "none", scrollTrigger: { trigger: root, start: "top 70%", end: "bottom 60%", scrub: 0.6 } });
        items.forEach((el) => {
          ScrollTrigger.create({ trigger: el, start: "top 68%", toggleClass: { targets: el, className: "is-active" } });
        });
      }, root);
      cleanup = () => ctx.revert();
    })();
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return (
    <section className="hx-section" id="how">
      <div className="container-x">
        <SectionHead eyebrow="How it works" title="From registration to scorecard in 6 steps" />
        <div className="tl" ref={ref}>
          <div className="tl-track" />
          <div className="tl-fill" />
          {STEPS.map((s, i) => (
            <div key={s.title} className="tl-item">
              <div className="tl-dot">{pad(i + 1)}</div>
              <Reveal y={22}>
                <div className="tl-card">
                  <h5>
                    <s.icon /> {s.title}
                  </h5>
                  <p>{s.text}</p>
                </div>
              </Reveal>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ====================================================== results demo */
const SAMPLE = { total: 604, max: 720, correct: 156, wrong: 20, skipped: 4, batchRank: 4, batchTotal: 142, overall: 126, overallTotal: 1284, percentile: 99.2 };
const SAMPLE_SUBJECTS = [
  { name: "Physics", score: 152, max: 180, c1: "#2457a6", c2: "#6e9bf0" },
  { name: "Chemistry", score: 160, max: 180, c1: "#13b5a5", c2: "#7fe3da" },
  { name: "Biology", score: 292, max: 360, c1: "#7c3aed", c2: "#b794f6" },
];
const SAMPLE_TREND = [468, 512, 548, 579, 604];

export function ResultsSection() {
  const frac = SAMPLE.total / SAMPLE.max;
  const min = 400;
  const pts = SAMPLE_TREND.map((v, i) => [10 + i * 70, 100 - ((v - min) / (SAMPLE.max - min)) * 90] as const);
  const path = pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
  return (
    <section className="hx-section alt" id="results">
      <div className="container-x">
        <SectionHead eyebrow="Results & performance" title="A scorecard that tells you exactly where you stand" text="Every examination ends with an instant, detailed report. The figures below are a sample for illustration." />
        <div className="rs-wrap">
          <Reveal>
            <div className="rs-card h-full">
              <div className="rs-head">
                <div>
                  <h5>NEET Model Examination · Score Card</h5>
                  <small>Sample scorecard — illustration only</small>
                </div>
                <Pill tone="teal">Sample</Pill>
              </div>
              <div className="rs-body">
                <div className="rs-top">
                  <div className="rs-donut">
                    <svg viewBox="0 0 120 120" aria-hidden>
                      <defs>
                        <linearGradient id="rsg" x1="0" y1="0" x2="1" y2="1">
                          <stop offset="0%" stopColor="#2457a6" />
                          <stop offset="100%" stopColor="#13b5a5" />
                        </linearGradient>
                      </defs>
                      <circle cx="60" cy="60" r="52" fill="none" stroke="#e7edf8" strokeWidth="12" />
                      <m.circle cx="60" cy="60" r="52" fill="none" stroke="url(#rsg)" strokeWidth="12" strokeLinecap="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: frac }} viewport={{ once: true }} transition={{ duration: 1.6, ease: "easeOut" }} />
                    </svg>
                    <div className="center">
                      <b>
                        <Counter to={SAMPLE.total} />
                      </b>
                      <small>out of {SAMPLE.max}</small>
                    </div>
                  </div>
                  <div className="rs-tiles">
                    <div className="rs-tile">
                      <b className="text-green">
                        <Counter to={SAMPLE.correct} />
                      </b>
                      <small>Correct</small>
                    </div>
                    <div className="rs-tile">
                      <b className="text-rose">
                        <Counter to={SAMPLE.wrong} />
                      </b>
                      <small>Incorrect</small>
                    </div>
                    <div className="rs-tile">
                      <b className="text-ink-2">
                        <Counter to={SAMPLE.skipped} />
                      </b>
                      <small>Unanswered</small>
                    </div>
                  </div>
                </div>
                <div className="rs-bars">
                  {SAMPLE_SUBJECTS.map((s) => (
                    <div key={s.name} className="rs-bar" style={{ "--c1": s.c1, "--c2": s.c2 } as CSSProperties}>
                      <div className="lab">
                        <span>{s.name}</span>
                        <span>
                          {s.score} / {s.max}
                        </span>
                      </div>
                      <div className="track">
                        <m.div className="fill" initial={{ width: 0 }} whileInView={{ width: `${(s.score / s.max) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1.3, ease: "easeOut", delay: 0.15 }} />
                      </div>
                    </div>
                  ))}
                </div>
                <Link href="/verify" className="btn btn-light-navy w-full sm:w-auto sm:self-start">
                  <Download /> How scorecards are verified
                </Link>
              </div>
            </div>
          </Reveal>

          <div className="rs-side">
            <Reveal delay={0.1}>
              <div className="rs-ranks">
                <div className="rs-rank">
                  <div className="l">Batch rank</div>
                  <div className="v">
                    #<Counter to={SAMPLE.batchRank} /> <small>of {SAMPLE.batchTotal}</small>
                  </div>
                </div>
                <div className="rs-rank">
                  <div className="l">Overall rank</div>
                  <div className="v">
                    #<Counter to={SAMPLE.overall} /> <small>of {SAMPLE.overallTotal.toLocaleString("en-IN")}</small>
                  </div>
                </div>
                <div className="rs-rank">
                  <div className="l">Percentile</div>
                  <div className="v">
                    <Counter to={SAMPLE.percentile} decimals={1} />
                  </div>
                </div>
                <div className="rs-rank">
                  <div className="l">Accuracy</div>
                  <div className="v">
                    <Counter to={Math.round((SAMPLE.correct / (SAMPLE.correct + SAMPLE.wrong)) * 100)} suffix="%" />
                  </div>
                </div>
              </div>
            </Reveal>
            <Reveal delay={0.18}>
              <div className="rs-spark">
                <h6>Score trend across five examinations</h6>
                <p>Track your improvement from one model test to the next.</p>
                <svg viewBox="0 0 300 110" aria-hidden>
                  <m.path d={path} fill="none" stroke="#7fe3da" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 1.6, ease: "easeInOut" }} />
                  {pts.map(([x, y], i) => (
                    <m.circle key={i} cx={x} cy={y} r="5" fill="#fff" initial={{ scale: 0, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ delay: 0.3 + i * 0.28, type: "spring", stiffness: 260, damping: 16 }} />
                  ))}
                </svg>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}

/* =========================================================== pricing */
export function PricingSection({ plans }: { plans: Plan[] }) {
  return (
    <section className="hx-section" id="pricing">
      <div className="container-x">
        <SectionHead eyebrow="Examination Fees" title="Simple, transparent pricing" text="All fees include GST. You pay once per registration." />
        <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((p) => (
            <StaggerItem key={p.id}>
              <TiltCard max={5}>
                <div className={`price-card ${p.isFeatured ? "featured" : ""}`}>
                  {p.isFeatured && <span className="ribbon">RECOMMENDED</span>}
                  <h4>{p.name}</h4>
                  <p className={`text-sm ${p.isFeatured ? "" : "text-ink-3"}`} style={p.isFeatured ? { color: "#c3d0ea" } : undefined}>
                    {p.description}
                  </p>
                  <div className="price mt-3">
                    {inr(p.price)} <small>/ {p.examsIncluded > 1 ? "series" : "exam"}</small>
                  </div>
                  <ul className="price-feats flex-1">
                    {(p.features ?? []).map((f) => (
                      <li key={f}>
                        <CircleCheckBig /> {f}
                      </li>
                    ))}
                  </ul>
                  <Link href={`/register?plan=${p.code}`} className={`btn w-full ${p.isFeatured ? "btn-gold" : "btn-hx"}`}>
                    Choose plan <ArrowRight />
                  </Link>
                </div>
              </TiltCard>
            </StaggerItem>
          ))}
        </Stagger>
        <Reveal className="flex flex-wrap justify-center gap-x-8 gap-y-3 mt-10 text-sm text-ink-2">
          <span className="inline-flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal" /> Secure online payment
          </span>
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal" /> Verified on the server
          </span>
          <span className="inline-flex items-center gap-2">
            <Target className="w-4 h-4 text-teal" /> GST invoice emailed
          </span>
        </Reveal>
      </div>
    </section>
  );
}

/* ================================================================ faq */
export const FAQ: readonly (readonly [string, (name: string) => string])[] = [
  ["Is this the official NEET (UG) examination?", (n) => `No. This is an independent model examination series by ${n}. It follows the NEET (UG) pattern for practice and is not connected with the National Testing Agency.`],
  ["When can I start the examination?", () => "The Start button appears on your dashboard once the administrator puts your batch's examination live. You will also get an alert on your dashboard."],
  ["What happens if my internet disconnects?", () => "Every answer is saved on the server the moment you choose it. Reconnect and log in again to continue. The server timer keeps running, so reconnect as quickly as you can."],
  ["When will results be published?", () => "Answers are evaluated automatically once the exam ends. The examination cell reviews the results and usually publishes them within 48 hours. You will be told by email and on your dashboard."],
  ["My payment was deducted but shows pending.", () => "Payments are confirmed with the payment gateway on the server, which usually takes a few minutes. If the status is still pending after 30 minutes, contact support with your transaction ID."],
  ["Can I get a refund?", () => "You can ask for a refund up to 72 hours before your batch's examination. Approved refunds reach your original payment method within 5–7 working days."],
];

export function FaqSection({ inst }: { inst?: Institution }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="hx-section alt" id="faq">
      <div className="container-x grid lg:grid-cols-3 gap-12">
        <Reveal>
          <span className="hx-eyebrow">FAQ</span>
          <h2 className="font-extrabold text-3xl mb-3 text-navy-800">Frequently asked questions</h2>
          <p className="text-ink-2 mb-4">Have another question? Our examination cell answers between 9 AM and 7 PM, Monday to Saturday.</p>
          <a href="#contact" className="btn btn-hx" onClick={(e) => scrollToHash(e, "#contact")}>
            <Headphones /> Contact support
          </a>
        </Reveal>
        <div className="lg:col-span-2">
          {FAQ.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <Reveal key={q} delay={i * 0.04} y={18}>
                <div className={`hx-acc ${isOpen ? "open" : ""}`}>
                  <button type="button" className="hx-acc-q" aria-expanded={isOpen} aria-controls={`faq-${i}`} onClick={() => setOpen(isOpen ? null : i)}>
                    <span>{q}</span>
                    <span className="chev">
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <m.div id={`faq-${i}`} role="region" key="a" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} style={{ overflow: "hidden" }}>
                        <div className="hx-acc-a">{a(inst?.name ?? "our academy")}</div>
                      </m.div>
                    )}
                  </AnimatePresence>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ========================================================== contact */
export function ContactSection({ inst }: { inst?: Institution }) {
  const info: { icon: LucideIcon; bg: string; title: string; value: string | null | undefined }[] = [
    { icon: MapPin, bg: "linear-gradient(145deg,#2457a6,#102d62)", title: "Address", value: inst?.address },
    { icon: Phone, bg: "linear-gradient(145deg,#13b5a5,#0b7f75)", title: "Phone", value: inst?.phone ? `${inst.phone} · Mon–Sat, 9 AM – 7 PM` : null },
    { icon: Mail, bg: "linear-gradient(145deg,#f3a712,#c98500)", title: "Email", value: inst?.email },
  ];
  return (
    <section className="hx-section !pt-0" id="contact">
      <div className="container-x">
        <Reveal>
          <div className="hx-cta mb-14">
            <div className="grid lg:grid-cols-3 gap-6 items-center">
              <div className="lg:col-span-2">
                <h2 className="font-extrabold text-3xl mb-2">Ready to test yourself on the real pattern?</h2>
                <p style={{ color: "#c3d0ea" }}>Register today and get your batch and exam timing on your dashboard right away.</p>
              </div>
              <div className="lg:text-right">
                <Link href="/register" className="btn btn-gold btn-lg">
                  Start Registration <ArrowRight />
                </Link>
              </div>
            </div>
          </div>
        </Reveal>
        <div className="grid lg:grid-cols-12 gap-8">
          <Reveal className="lg:col-span-5">
            <h3 className="font-extrabold text-2xl mb-2 text-navy-800">Contact the examination cell</h3>
            <p className="text-ink-2 mb-5">Questions about registration, payments or schedules? Send us a message and we will get back to you shortly.</p>
            <div className="grid gap-4">
              {info.map((i) => (
                <div key={i.title} className="hx-info">
                  <span className="ico" style={{ background: i.bg }}>
                    <i.icon />
                  </span>
                  <div>
                    <b className="text-navy-800">{i.title}</b>
                    <div className="text-ink-2 text-sm">{i.value || "—"}</div>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
          <Reveal className="lg:col-span-7" delay={0.1}>
            <ContactForm />
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/** Same fields, endpoint and validation handling as before; only the presentation changed. */
function ContactForm() {
  const toast = useToast();
  const { run, busy } = useAction();
  const [f, setF] = useState({ name: "", mobile: "", email: "", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    await run("send", async () => {
      try {
        await http.post("/api/public/contact", { ...f, email: f.email || undefined });
        toast.success("Message sent", "Thank you! Our team will contact you shortly.");
        setF({ name: "", mobile: "", email: "", message: "" });
      } catch (err) {
        setErrors((err as ApiClientError).fields ?? {});
        toast.error("Could not send", (err as Error).message);
      }
    });
  };
  return (
    <form className="hx-contact-card grid md:grid-cols-2 gap-4" onSubmit={submit} noValidate>
      <Field label="Full name" required error={errors.name}>
        <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Your name" invalid={!!errors.name} />
      </Field>
      <Field label="Mobile number" required error={errors.mobile}>
        <Input value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} placeholder="10-digit mobile" inputMode="numeric" maxLength={10} invalid={!!errors.mobile} />
      </Field>
      <Field label="Email" error={errors.email} className="md:col-span-2">
        <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="you@example.com" invalid={!!errors.email} />
      </Field>
      <Field label="Message" required error={errors.message} className="md:col-span-2">
        <Textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="How can we help?" invalid={!!errors.message} />
      </Field>
      <div className="md:col-span-2">
        <button className="btn btn-hx btn-lg" disabled={!!busy}>
          Send message <Send />
        </button>
      </div>
    </form>
  );
}
