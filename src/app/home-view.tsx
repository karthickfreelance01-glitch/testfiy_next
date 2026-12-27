"use client";

import { ArrowRight, Award, Calendar, CircleCheck, Clock, Save, ShieldCheck, Timer, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { useApi, useNow } from "@/hooks/use-api";
import { fmtClock, inr } from "@/lib/format";
import { scrollToHash, scrollToSection } from "@/lib/scroll";
import { SiteFooter, SiteNav } from "@/components/site";
import { Pill } from "@/components/ui";
import { Floater, HeroStage, ParallaxTilt } from "@/components/home/hero-stage";
import { Counter, MotionProvider, Reveal, ScrollProgress } from "@/components/home/motion";
import { ContactSection, ExamsSection, FaqSection, FeaturesSection, PricingSection, ResultsSection, RulesSection, TimelineSection } from "@/components/home/sections";
import { formatDuration, pad, sessionStart, type HomeData } from "@/components/home/types";

function HeroCountdown({ target }: { target: number }) {
  const now = useNow(1000);
  const s = Math.max(0, Math.floor((target - now) / 1000));
  const parts: [string, number][] = [
    ["Days", Math.floor(s / 86400)],
    ["Hours", Math.floor((s % 86400) / 3600)],
    ["Mins", Math.floor((s % 3600) / 60)],
    ["Secs", s % 60],
  ];
  return (
    <div className="hx-count" role="timer" aria-label="Time until the examination starts">
      {parts.map(([label, v]) => (
        <div key={label}>
          <b>{pad(v)}</b>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}

export default function HomeView() {
  const home = useApi<HomeData>("/api/public/home");
  const { data } = home;
  const inst = data?.institution;
  const sessions = data?.sessions ?? [];
  const next = sessions.find((s) => s.status !== "draft") ?? sessions[0];
  const featured = data?.plans.find((p) => p.isFeatured) ?? data?.plans[0];
  const year = new Date().getFullYear();

  // Arriving with a hash (e.g. /#exams from another page or an old bookmark): scroll there, then clean the address bar.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const t = window.setTimeout(() => scrollToSection(hash), 500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <MotionProvider>
      <ScrollProgress />
      <SiteNav inst={inst} onHome />

      {/* ------------------------------------------------------- Hero */}
      <section className="hx-hero" id="home">
        <span className="hero-orb hero-orb-a" aria-hidden />
        <span className="hero-orb hero-orb-b" aria-hidden />
        <span className="hx-grid" aria-hidden />
        <div className="container-x grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <Reveal y={16}>
              <div className="hx-badge mb-6">
                <b>
                  {year}–{String(year + 1).slice(2)}
                </b>
                NEET (UG) Model Examination Series
              </div>
            </Reveal>
            <Reveal delay={0.08}>
              <h1 className="mb-6">
                Practice Like the <span className="grad-text">Real NEET</span>, on a <span className="grad-text">Live Exam Platform.</span>
              </h1>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="lead mb-8">Full-length 720-mark model examinations conducted live, with server-controlled timing, instant automatic evaluation, all-India-style ranks and a downloadable NEET-style scorecard.</p>
            </Reveal>
            <Reveal delay={0.24}>
              <div className="flex flex-wrap gap-3 mb-10">
                <Link href="/register" className="btn btn-hx btn-lg">
                  Register for Model Exam <ArrowRight />
                </Link>
                <a href="#exams" className="btn btn-glass btn-lg" onClick={(e) => scrollToHash(e, "#exams")}>
                  <Calendar /> View Schedule
                </a>
              </div>
            </Reveal>
            <Reveal delay={0.32}>
              <div className="hx-stats">
                <div className="hx-stat">
                  <div className="n">{sessions.length ? <Counter to={sessions.length} /> : "—"}</div>
                  <div className="t">Upcoming examinations</div>
                </div>
                <div className="hx-stat">
                  <div className="n">
                    <Counter to={next?.exam.totalQuestions ?? 180} />
                  </div>
                  <div className="t">Questions per test</div>
                </div>
                <div className="hx-stat">
                  <div className="n">
                    <Counter to={next?.exam.totalMarks ?? 720} />
                  </div>
                  <div className="t">Maximum marks</div>
                </div>
              </div>
            </Reveal>
          </div>

          <div className="lg:col-span-6">
            <HeroStage>
              <ParallaxTilt className="hx-card-wrap">
                <div className="hx-card glass">
                  <div className="hx-card-top">
                    <div className="flex justify-between items-center relative z-[1]">
                      <span className="ls-up" style={{ color: "#9fb4dc" }}>
                        Next live examination
                      </span>
                      <Pill live>{next?.status === "live" ? "LIVE NOW" : "LIVE SOON"}</Pill>
                    </div>
                    <h4>{next?.exam.title ?? (home.loading ? "Loading…" : "No examination scheduled")}</h4>
                    {next && (
                      <div className="meta">
                        {next.batch.name} · {new Date(`${next.scheduledDate}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {fmtClock(next.startTime)} IST
                      </div>
                    )}
                  </div>
                  <div className="hx-card-body">
                    {next && <HeroCountdown target={sessionStart(next)} />}
                    <div className="hx-mini">
                      <span>
                        <Clock /> {next ? formatDuration(next.exam.durationMinutes) : "3h 20m"}
                      </span>
                      <span>
                        <Award /> {next?.exam.totalMarks ?? 720} marks (+{next?.exam.positiveMarks ?? 4} / −{next?.exam.negativeMarks ?? 1})
                      </span>
                      <span>
                        <Timer /> Server-controlled timer
                      </span>
                      <span>
                        <Save /> Answers auto-save
                      </span>
                    </div>
                    <Link href="/register" className="btn btn-hx w-full">
                      Reserve your seat{featured ? ` — ${inr(featured.price)}` : ""}
                    </Link>
                  </div>
                </div>
              </ParallaxTilt>

              <Floater className="hx-pos-a hidden sm:block" depth={26}>
                <div className="hx-chip glass">
                  <span className="ico ico-green">
                    <CircleCheck />
                  </span>
                  <div>
                    <b>Instant results</b>
                    <small>Evaluated the moment the exam ends</small>
                  </div>
                </div>
              </Floater>
              <Floater className="hx-pos-b hidden sm:block" depth={34} delay={1.2}>
                <div className="hx-chip glass">
                  <span className="ico ico-violet">
                    <Trophy />
                  </span>
                  <div>
                    <b>Batch & overall rank</b>
                    <small>With NTA-style percentile</small>
                  </div>
                </div>
              </Floater>
              <Floater className="hx-pos-c" depth={20} delay={2.1}>
                <div className="hx-chip glass">
                  <span className="ico ico-teal">
                    <ShieldCheck />
                  </span>
                  <div>
                    <b>Real exam environment</b>
                    <small>Palette · review · sections</small>
                  </div>
                </div>
              </Floater>
            </HeroStage>
          </div>
        </div>
      </section>

      <ExamsSection sessions={sessions} loading={home.loading && !data} error={!!home.error && !data} onRetry={home.refetch} />
      <RulesSection next={next} />
      <FeaturesSection />
      <TimelineSection />
      <ResultsSection />
      <PricingSection plans={data?.plans ?? []} />
      <FaqSection inst={inst} />
      <ContactSection inst={inst} />

      <SiteFooter inst={inst} />
    </MotionProvider>
  );
}
