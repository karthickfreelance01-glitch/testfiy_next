"use client";

import { AnimatePresence, m, useInView, useReducedMotion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ClipboardList,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Headphones,
  ListOrdered,
  Mail,
  MapPin,
  MonitorCheck,
  Phone,
  Quote,
  Radio,
  ShieldCheck,
  Timer,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useToast } from "@/components/providers";
import type { Institution } from "@/components/site";
import { Field, Input, LoadingBlock, Pill, StatusPill, Textarea } from "@/components/ui";
import { useAction } from "@/hooks/use-api";
import { http, type ApiClientError } from "@/lib/client";
import { fmtClock, inr } from "@/lib/format";
import { scrollToHash } from "@/lib/scroll";
import { Stage3D } from "./hero-stage";
import { Counter, Reveal, Stagger, StaggerItem, TiltCard } from "./motion";
import type { HomeData, Plan, Testimonial, UpSession } from "./types";

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const longDate = (iso: string) => day(iso).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

function Head({ eyebrow, title, text, light }: { eyebrow: string; title: string; text?: string; light?: boolean }) {
  return (
    <Reveal>
      <div className={`sec-head ${light ? "light" : ""}`}>
        <span className="sec-eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
    </Reveal>
  );
}

/* ------------------------------------------------------------ statistics */
const STATS = [
  ["students", "Registered Students", Users],
  ["questions", "Questions Available", CircleHelp],
  ["exams", "Model Examinations", ClipboardList],
  ["assessments", "Successful Assessments", BadgeCheck],
] as const;

/** Live database counts (or the figures set in Settings → Website). */
export function StatsBand({ stats, loading }: { stats?: HomeData["stats"]; loading: boolean }) {
  if (!loading && !stats) return null;
  return (
    <section className="stats-band" aria-label="TESTIFY in numbers">
      <div className="container-x">
        <div className="stats-panel">
          {STATS.map(([key, label, Icon]) => (
            <div key={key} className="stat-item">
              <span className="stat-icon">
                <Icon />
              </span>
              <b>{stats ? <Counter key={stats[key]} to={stats[key]} /> : "—"}</b>
              <small>{label}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- about */
const ABOUT = [
  "Structured examination preparation",
  "Real-time online examinations",
  "Subject-wise assessment",
  "Instant evaluation",
  "Performance tracking",
  "Downloadable scorecards",
];

export function AboutSection({ brand }: { brand: string }) {
  return (
    <section className="sec" id="about">
      <div className="container-x grid lg:grid-cols-2 gap-12 items-center">
        <Reveal>
          <span className="sec-eyebrow">About {brand}</span>
          <h2 className="sec-title">Smarter Preparation. Better Performance.</h2>
          <p className="text-ink-2 mb-6">
            {brand} is an online examination and assessment platform for medical entrance students. You write full-length model examinations on the NEET (UG) pattern, at a fixed time, with the rest of your batch, and then see exactly where you stand.
          </p>
          <ul className="grid sm:grid-cols-2 gap-3 mb-8">
            {ABOUT.map((a) => (
              <li key={a} className="check-item">
                <CircleCheck />
                {a}
              </li>
            ))}
          </ul>
          <a href="#exams" className="btn btn-navy btn-lg btn-shine" onClick={(e) => scrollToHash(e, "#exams")}>
            See upcoming examinations <ArrowRight />
          </a>
        </Reveal>
        <Reveal delay={0.1}>
          <Stage3D
            variant="about"
            label="Books, a graduation cap, a DNA strand and molecules"
            className="stage-about"
            fallback={
              <span className="fallback-badge">
                <GraduationCap />
              </span>
            }
          />
        </Reveal>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- examinations */
export function ExamsSection({ sessions, loading, error, onRetry }: { sessions: UpSession[]; loading: boolean; error: boolean; onRetry: () => void }) {
  const [open, setOpen] = useState<UpSession | null>(null);
  return (
    <section className="sec soft" id="exams">
      <div className="container-x">
        <Head eyebrow="Schedule" title="Upcoming Examinations" text="Each examination is held live for its batch. Register before the date to get your place." />
        {loading ? (
          <LoadingBlock className="min-h-[16rem]" />
        ) : error ? (
          <p className="text-center text-ink-3">
            The examination list could not be loaded.{" "}
            <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : !sessions.length ? (
          <p className="text-center text-ink-3">New examinations will be announced here.</p>
        ) : (
          <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sessions.map((s) => {
              const d = day(s.scheduledDate);
              return (
                <StaggerItem key={s.id} className="h-full">
                  <TiltCard className="h-full">
                    <article className={`xcard ${s.status === "live" ? "is-live" : ""}`}>
                      <div className="flex gap-3 items-start mb-4">
                        <div className="date-chip">
                          <div className="d">{d.getDate()}</div>
                          <div className="m">{d.toLocaleDateString("en-GB", { month: "short" })}</div>
                        </div>
                        <div>
                          <StatusPill status={s.status === "live" ? "live" : "upcoming"} />
                          <h3 className="mt-2 text-lg font-bold">{s.exam.title}</h3>
                        </div>
                      </div>
                      <ul className="meta-list mb-6">
                        <li>
                          <CalendarDays /> {longDate(s.scheduledDate)}
                        </li>
                        <li>
                          <Timer /> {s.exam.durationMinutes} minutes, from {fmtClock(s.startTime)}
                        </li>
                        <li>
                          <ListOrdered /> {s.exam.totalQuestions} questions, {s.exam.totalMarks} marks
                        </li>
                        <li>
                          <Users /> {s.batch.name}
                        </li>
                      </ul>
                      <div className="grid grid-cols-2 gap-2 mt-auto">
                        <button type="button" className="btn btn-outline-navy" onClick={() => setOpen(s)}>
                          View Details
                        </button>
                        <ExamAction s={s} />
                      </div>
                    </article>
                  </TiltCard>
                </StaggerItem>
              );
            })}
          </Stagger>
        )}
      </div>
      <ExamModal s={open} onClose={() => setOpen(null)} />
    </section>
  );
}

function ExamAction({ s }: { s: UpSession }) {
  if (s.status === "live") {
    return (
      <Link href="/student" className="btn btn-gold btn-shine">
        Log in to write
      </Link>
    );
  }
  return s.registrationOpen ? (
    <Link href={`/register?session=${s.id}`} className="btn btn-gold btn-shine">
      Register Now
    </Link>
  ) : (
    <span className="self-center text-center text-sm text-ink-3">Registration closed</span>
  );
}

function ExamModal({ s, onClose }: { s: UpSession | null; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!s) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    close.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [s, onClose]);

  return (
    <AnimatePresence>
      {s && (
        <m.div className="xmodal" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <m.div
            className="xmodal-box"
            role="dialog"
            aria-modal="true"
            aria-label={s.exam.title}
            initial={{ y: 30, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 20, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="xmodal-head">
              <div>
                <small>{s.exam.code}</small>
                <h3>{s.exam.title}</h3>
              </div>
              <button ref={close} type="button" onClick={onClose} aria-label="Close">
                <X />
              </button>
            </div>
            <dl className="xmodal-list">
              {[
                ["Date", longDate(s.scheduledDate)],
                ["Time", `${fmtClock(s.startTime)} – ${fmtClock(s.endTime)} IST`],
                ["Duration", `${s.exam.durationMinutes} minutes`],
                ["Batch", s.batch.name],
                ["Questions", `${s.exam.totalQuestions} (${s.exam.subjects.map((x) => `${x.name} ${x.questionCount}`).join(", ")})`],
                ["Marks", `${s.exam.totalMarks}, +${s.exam.positiveMarks} / −${s.exam.negativeMarks}`],
                ...(s.exam.syllabus ? [["Syllabus", s.exam.syllabus]] : []),
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="p-5 pt-0 grid" onClick={onClose}>
              <ExamAction s={s} />
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------- why */
const WHY: [LucideIcon, string, string][] = [
  [MonitorCheck, "Online Examination", "Write full-length model examinations on a computer, tablet or phone."],
  [Radio, "Real-Time Assessment", "The whole batch starts together and one server clock runs for all."],
  [ShieldCheck, "Secure Examination System", "Answers are saved on the server, and tab switches during the exam are recorded."],
  [BarChart3, "Subject-Wise Performance", "See your marks in Physics, Chemistry, Botany and Zoology."],
  [ClipboardList, "Detailed Result Analysis", "Review correct, incorrect and unanswered questions with your rank."],
  [Download, "Downloadable Scorecards", "Every scorecard has its own number and a QR code for verification."],
];

export function WhySection({ brand }: { brand: string }) {
  return (
    <section className="sec" id="features">
      <div className="container-x">
        <Head eyebrow="Features" title={`Why Choose ${brand}?`} text="Practice helps most when it feels like the real day. These are the things we take care of." />
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {WHY.map(([Icon, title, text]) => (
            <StaggerItem key={title} className="h-full">
              <TiltCard className="h-full" max={5}>
                <div className="fcard">
                  <span className="fcard-icon">
                    <Icon />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </TiltCard>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- how it works */
const STEPS: [string, string][] = [
  ["Register", "Complete your student registration."],
  ["Make Payment", "Securely pay the examination registration fee."],
  ["Attend Examination", "Log in and write your assigned examination when it is activated."],
  ["View Results", "Check your published results and download your scorecard."],
];

export function HowSection() {
  return (
    <section className="sec soft" id="how">
      <div className="container-x">
        <Head eyebrow="Process" title="How It Works" text="Four steps from registration to your scorecard." />
        <div className="journey">
          <div className="journey-line" aria-hidden>
            <span data-line />
          </div>
          <Stagger className="journey-steps">
            {STEPS.map(([title, text], i) => (
              <StaggerItem key={title} className="journey-step">
                <span className="journey-num">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- subjects */
const SUBJECTS: { name: string; text: string; art: ReactNode }[] = [
  {
    name: "Physics",
    text: "Mechanics, electrodynamics, optics and modern physics.",
    art: (
      <>
        <ellipse cx="60" cy="60" rx="46" ry="17" />
        <ellipse cx="60" cy="60" rx="46" ry="17" transform="rotate(60 60 60)" />
        <ellipse cx="60" cy="60" rx="46" ry="17" transform="rotate(120 60 60)" />
        <circle cx="60" cy="60" r="8" className="fill" />
        <circle cx="106" cy="60" r="4" className="fill" />
      </>
    ),
  },
  {
    name: "Chemistry",
    text: "Physical, organic and inorganic chemistry.",
    art: (
      <>
        <path d="M47 16h26M52 16v32L26 96a8 8 0 0 0 7 12h54a8 8 0 0 0 7-12L68 48V16" />
        <path d="M37 78h46l13 22a3 3 0 0 1-3 5H27a3 3 0 0 1-3-5z" className="soft" />
        <circle cx="52" cy="90" r="4" className="fill" />
        <circle cx="70" cy="84" r="3" className="fill" />
        <circle cx="63" cy="66" r="2.5" className="fill" />
      </>
    ),
  },
  {
    name: "Botany",
    text: "Plant diversity, physiology, genetics and ecology.",
    art: (
      <>
        <path d="M60 108V52" />
        <path d="M60 64C30 66 18 44 20 24c24-2 42 12 40 40z" className="soft" />
        <path d="M60 80c28 2 42-18 40-38-22-2-40 10-40 38z" className="soft" />
        <path d="M60 64 34 36M60 80l24-24M40 108h40" />
      </>
    ),
  },
  {
    name: "Zoology",
    text: "Human physiology, animal diversity and biotechnology.",
    art: (
      <>
        <path d="M60 102S18 76 18 46c0-14 11-24 23-24 9 0 16 5 19 12 3-7 10-12 19-12 12 0 23 10 23 24 0 30-42 56-42 56z" className="soft" />
        <path d="M14 62h26l8-18 13 34 9-24 6 8h30" />
      </>
    ),
  },
];

export function SubjectsSection() {
  return (
    <section className="sec" id="subjects">
      <div className="container-x">
        <Head eyebrow="Syllabus" title="Four Subjects, One Pattern" text="Each model examination has 45 questions in every subject." />
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {SUBJECTS.map((s) => (
            <StaggerItem key={s.name} className="h-full">
              <TiltCard className="h-full" max={10}>
                <div className="subject">
                  <svg viewBox="0 0 120 120" aria-hidden>
                    {s.art}
                  </svg>
                  <h3>{s.name}</h3>
                  <p>{s.text}</p>
                  <span>45 questions · 180 marks</span>
                </div>
              </TiltCard>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- showcase */
const DEMO = [
  { subject: "Physics", text: "The SI unit of electric capacitance is the:", options: ["Henry", "Farad", "Weber", "Tesla"] },
  { subject: "Chemistry", text: "The pH of a neutral solution at 25 °C is:", options: ["0", "1", "7", "14"] },
  { subject: "Zoology", text: "The pacemaker of the human heart is the:", options: ["Atrium", "Ventricle", "SA node", "Aorta"] },
];

export function ShowcaseSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotateX = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [0.92, 1]);

  const [seconds, setSeconds] = useState(11_998);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const q = DEMO[index];

  useEffect(() => {
    if (!inView) return;
    const t = window.setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 11_998)), 1000);
    return () => window.clearInterval(t);
  }, [inView]);

  const clock = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((n) => String(n).padStart(2, "0")).join(":");

  return (
    <section className="sec navy overflow-hidden" id="experience">
      <div className="container-x">
        <Head light eyebrow="Interactive preview" title="Experience the Future of Online Examinations." text="Try it: choose an answer, move between questions and submit. These are sample questions; nothing is saved." />
        <div ref={ref} className="laptop-wrap">
          <m.div className="laptop" style={reduce ? undefined : { rotateX, scale, transformPerspective: 1400 }}>
            <div className="laptop-screen">
              <div className="ex-top">
                <b>TESTIFY</b>
                <span className="hidden sm:inline">NEET Model Examination · Preview</span>
                <span className="ex-timer" role="timer" aria-label="Sample countdown">
                  <Clock /> {clock}
                </span>
              </div>
              <div className="ex-body">
                <div className="ex-question">
                  <span className="ex-tag">
                    Question {index + 1} of {DEMO.length} · {q.subject}
                  </span>
                  <p>{q.text}</p>
                  <div role="radiogroup" aria-label={q.text}>
                    {q.options.map((o, i) => (
                      <button key={o} type="button" role="radio" aria-checked={answers[index] === i} className={`ex-option ${answers[index] === i ? "on" : ""}`} onClick={() => setAnswers({ ...answers, [index]: i })}>
                        <i>{"ABCD"[i]}</i>
                        {o}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between gap-2 mt-3">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={!index} onClick={() => setIndex(index - 1)}>
                      <ChevronLeft /> Previous
                    </button>
                    <button type="button" className="btn btn-navy btn-sm" disabled={index === DEMO.length - 1} onClick={() => setIndex(index + 1)}>
                      Save &amp; Next <ChevronRight />
                    </button>
                  </div>
                </div>
                <div className="ex-side">
                  <b>Question palette</b>
                  <div className="ex-palette">
                    {Array.from({ length: 20 }, (_, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={i >= DEMO.length}
                        onClick={() => setIndex(i)}
                        className={`${answers[i] !== undefined ? "done" : ""} ${i === index ? "now" : ""}`}
                        aria-label={`Question ${i + 1}`}
                      >
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-gold w-full" onClick={() => setSubmitted(true)}>
                    Submit
                  </button>
                  {submitted && (
                    <p className="ex-note">
                      You answered {Object.keys(answers).length} of {DEMO.length}. <Link href="/register">Register</Link> to write a real examination.
                    </p>
                  )}
                </div>
              </div>
            </div>
            <div className="laptop-base" />
          </m.div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- results */
const MARKS = [
  ["Physics", 138],
  ["Chemistry", 146],
  ["Botany", 152],
  ["Zoology", 143],
] as const;
const TOTAL = MARKS.reduce((a, [, v]) => a + v, 0);

export function ResultsSection() {
  return (
    <section className="sec" id="results">
      <div className="container-x grid lg:grid-cols-2 gap-12 items-center">
        <Reveal>
          <span className="sec-eyebrow">Results</span>
          <h2 className="sec-title">Know exactly where you stand.</h2>
          <p className="text-ink-2 mb-6">When the result is published you get your marks in every subject, your total, your rank and a scorecard you can download as a PDF.</p>
          <div className="grid gap-4 mb-8">
            {MARKS.map(([name, got]) => (
              <div key={name}>
                <div className="flex justify-between text-sm font-semibold mb-1">
                  <span>{name}</span>
                  <span>{got} / 180</span>
                </div>
                <div className="meter">
                  <m.span initial={{ width: 0 }} whileInView={{ width: `${(got / 180) * 100}%` }} viewport={{ once: true }} transition={{ duration: 1, ease: "easeOut" }} />
                </div>
              </div>
            ))}
          </div>
          <Link href="/verify" className="btn btn-outline-navy">
            <BadgeCheck /> Verify a scorecard
          </Link>
        </Reveal>
        <Reveal delay={0.1}>
          <TiltCard max={6}>
            <div className="scorecard" aria-label="Sample scorecard">
              <span className="scorecard-mark" aria-hidden>
                SAMPLE
              </span>
              <div className="scorecard-head">
                <div>
                  <b>TESTIFY</b>
                  <small>Statement of Marks</small>
                </div>
                <Pill tone="gold">SAMPLE</Pill>
              </div>
              <div className="scorecard-body">
                <div className="flex justify-between text-sm mb-4">
                  <div>
                    <b>Sample Student</b>
                    <div className="text-ink-3">NEET Model Examination</div>
                  </div>
                  <FileText className="w-9 h-9 text-gold" />
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>Subject</th>
                      <th>Marks</th>
                      <th>Maximum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {MARKS.map(([name, got]) => (
                      <tr key={name}>
                        <td>{name}</td>
                        <td>{got}</td>
                        <td>180</td>
                      </tr>
                    ))}
                    <tr className="total">
                      <td>Total</td>
                      <td>{TOTAL}</td>
                      <td>720</td>
                    </tr>
                  </tbody>
                </table>
                <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                  {[
                    [`${((TOTAL / 720) * 100).toFixed(1)}%`, "Overall"],
                    ["12", "Rank"],
                    ["PDF", "Download"],
                  ].map(([v, l]) => (
                    <div key={l} className="bg-bg rounded-xl py-2">
                      <b className="block text-lg text-navy-800">{v}</b>
                      <small className="text-ink-3">{l}</small>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </TiltCard>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ fees */
export function FeesSection({ plans }: { plans: Plan[] }) {
  if (!plans.length) return null;
  return (
    <section className="sec soft" id="fees">
      <div className="container-x">
        <Head eyebrow="Fees" title="Examination Fees" text="All fees include GST. You pay once per registration." />
        <Stagger className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {plans.map((p) => (
            <StaggerItem key={p.id} className="h-full">
              <div className={`price-card card-hover ${p.isFeatured ? "featured" : ""}`}>
                {p.isFeatured && <span className="ribbon">MOST POPULAR</span>}
                <h4>{p.name}</h4>
                <p className={`text-sm ${p.isFeatured ? "text-white/80" : "text-ink-3"}`}>{p.description}</p>
                <div className="price">
                  {inr(p.price)} <small>/ {p.examsIncluded > 1 ? "series" : "exam"}</small>
                </div>
                <ul className="price-feats">
                  {p.features?.map((f) => (
                    <li key={f}>
                      <CircleCheck />
                      {f}
                    </li>
                  ))}
                </ul>
                <Link href={`/register?plan=${p.code}`} className={`btn btn-shine w-full mt-auto ${p.isFeatured ? "btn-gold" : "btn-outline-navy"}`}>
                  Choose plan
                </Link>
              </div>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- testimonials */
/** Only approved testimonials from Settings → Website; hidden when there are none. */
export function TestimonialsSection({ items }: { items: Testimonial[] }) {
  const track = useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  const slide = (dir: 1 | -1) => track.current?.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="sec" id="testimonials">
      <div className="container-x">
        <Head eyebrow="Students" title="What Our Students Say" />
        <div ref={track} className="carousel">
          {items.map((t, i) => (
            <figure key={`${t.name}-${i}`} className="testimonial">
              <Quote className="w-8 h-8 text-gold" />
              <blockquote>{t.review}</blockquote>
              <figcaption>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {t.photoUrl ? <img src={t.photoUrl} alt={t.name} width={48} height={48} loading="lazy" /> : <span>{t.name.charAt(0)}</span>}
                <div>
                  <b>{t.name}</b>
                  {t.exam && <small>{t.exam}</small>}
                </div>
              </figcaption>
            </figure>
          ))}
        </div>
        {items.length > 1 && (
          <div className="flex justify-center gap-2 mt-4">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => slide(-1)} aria-label="Previous testimonial">
              <ChevronLeft />
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => slide(1)} aria-label="Next testimonial">
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- faq */
const FAQ: [string, string][] = [
  ["How can I register?", "Choose Register Now, fill in your personal and academic details, add a photograph, pick a fee plan and set your password."],
  ["How do I pay the examination fee?", "After the registration form you pay online through Razorpay by UPI, card or net banking. A GST invoice is sent to your email."],
  ["How can I log in?", "Open Student Login and enter your email or registration number with your password. Your login is active once the payment is verified."],
  ["How do I attend examinations?", "Your examinations appear on your dashboard. The Start button works once the administrator makes your examination live."],
  ["Can I attend multiple model examinations?", "Yes. The series plans include more than one model examination; see Examination Fees for what each plan covers."],
  ["When will results be published?", "Answers are evaluated automatically when the examination ends. The examination cell reviews them and publishes the result, and you are told by email and on your dashboard."],
  ["How can I download my scorecard?", "After the result is published, open Download Scorecard in your student menu and save or print the PDF."],
];

export function FaqSection() {
  const [open, setOpen] = useState(0);
  return (
    <section className="sec soft" id="faq">
      <div className="container-x grid lg:grid-cols-12 gap-10">
        <Reveal className="lg:col-span-4">
          <span className="sec-eyebrow">Help</span>
          <h2 className="sec-title">Frequently Asked Questions</h2>
          <p className="text-ink-2 mb-4">Have another question? Our examination cell answers between 9 AM and 7 PM, Monday to Saturday.</p>
          <a href="#contact" className="btn btn-light-navy" onClick={(e) => scrollToHash(e, "#contact")}>
            <Headphones /> Contact support
          </a>
        </Reveal>
        <div className="lg:col-span-8">
          {FAQ.map(([q, a], i) => (
            <div key={q} className={`faq ${open === i ? "open" : ""}`}>
              <h3>
                <button type="button" id={`faq-q${i}`} aria-expanded={open === i} aria-controls={`faq-a${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  {q} <ChevronDown />
                </button>
              </h3>
              {/* The answer stays in the HTML for search engines; only its height changes. */}
              <div className="faq-panel" id={`faq-a${i}`} role="region" aria-labelledby={`faq-q${i}`} inert={open !== i}>
                <div>
                  <p>{a}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- contact */
/** Enquiries are saved and shown to the administrators. */
export function ContactSection({ inst }: { inst?: Institution }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const blank = { name: "", mobile: "", email: "", message: "" };
  const [f, setF] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    await run("send", async () => {
      try {
        await http.post("/api/public/contact", { ...f, email: f.email || undefined });
        toast.success("Message sent", "Our team will contact you shortly.");
        setF(blank);
      } catch (err) {
        setErrors((err as ApiClientError).fields ?? {});
        toast.error("Could not send", (err as Error).message);
      }
    });
  };
  const info: [LucideIcon, string, string | undefined, string | undefined][] = [
    [MapPin, "Address", inst?.address, undefined],
    [Phone, "Phone", inst?.phone, inst?.phone ? `tel:${inst.phone.replace(/\s/g, "")}` : undefined],
    [Mail, "Email", inst?.email, inst?.email ? `mailto:${inst.email}` : undefined],
  ];
  return (
    <section className="sec" id="contact">
      <div className="container-x grid lg:grid-cols-12 gap-10">
        <Reveal className="lg:col-span-5">
          <span className="sec-eyebrow">Contact</span>
          <h2 className="sec-title">Talk to the examination cell</h2>
          <p className="text-ink-2 mb-6">We answer Monday to Saturday, 9 AM to 7 PM.</p>
          <div className="grid gap-4">
            {info.map(([Icon, title, value, href]) => (
              <div key={title} className="flex gap-3">
                <span className="fcard-icon !m-0 !w-11 !h-11">
                  <Icon />
                </span>
                <div>
                  <b>{title}</b>
                  <div className="text-ink-2 break-words">{href ? <a href={href}>{value}</a> : value || "—"}</div>
                </div>
              </div>
            ))}
          </div>
        </Reveal>
        <Reveal className="lg:col-span-7" delay={0.1}>
          <form className="card-x card-x-body grid md:grid-cols-2 gap-4" onSubmit={submit} noValidate>
            <Field label="Full name" required error={errors.name}>
              <Input value={f.name} autoComplete="name" onChange={(e) => setF({ ...f, name: e.target.value })} invalid={!!errors.name} />
            </Field>
            <Field label="Mobile number" required error={errors.mobile}>
              <Input value={f.mobile} inputMode="numeric" maxLength={10} autoComplete="tel-national" onChange={(e) => setF({ ...f, mobile: e.target.value })} invalid={!!errors.mobile} />
            </Field>
            <Field label="Email (optional)" error={errors.email} className="md:col-span-2">
              <Input type="email" value={f.email} autoComplete="email" onChange={(e) => setF({ ...f, email: e.target.value })} invalid={!!errors.email} />
            </Field>
            <Field label="Message" required error={errors.message} className="md:col-span-2">
              <Textarea rows={4} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} invalid={!!errors.message} />
            </Field>
            <div className="md:col-span-2">
              <button className="btn btn-navy btn-shine" disabled={!!busy}>
                Send message <ArrowRight />
              </button>
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- cta */
export function FinalCta({ brand }: { brand: string }) {
  return (
    <section className="final-cta">
      <span className="blob blob-a" data-parallax="-30" aria-hidden />
      <div className="container-x grid lg:grid-cols-12 gap-8 items-center">
        <Reveal className="lg:col-span-8">
          <h2>Your Medical Dream Deserves the Best Preparation.</h2>
          <p>Start your examination journey with {brand} today.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className="btn btn-gold btn-lg btn-shine">
              Register Now <ArrowRight />
            </Link>
            <Link href="/student" className="btn btn-outline-light btn-lg">
              Student Login
            </Link>
          </div>
        </Reveal>
        <div className="lg:col-span-4">
          <Stage3D
            variant="cta"
            label="A golden graduation cap"
            className="stage-cta"
            fallback={
              <span className="fallback-badge">
                <GraduationCap />
              </span>
            }
          />
        </div>
      </div>
    </section>
  );
}
