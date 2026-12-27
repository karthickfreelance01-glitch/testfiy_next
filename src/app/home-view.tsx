"use client";

import { ArrowRight, Sparkle } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState } from "react";
import { HeroArt } from "@/components/home/hero-art";
import { Stage3D } from "@/components/home/hero-stage";
import { Counter, MotionProvider, ScrollProgress } from "@/components/home/motion";
import {
  AboutSection,
  ContactSection,
  ExamsSection,
  FaqSection,
  FeesSection,
  FinalCta,
  HowSection,
  ResultsSection,
  ShowcaseSection,
  StatsBand,
  SubjectsSection,
  TestimonialsSection,
  WhySection,
} from "@/components/home/sections";
import type { HomeData } from "@/components/home/types";
import { SiteFooter, SiteNav } from "@/components/site";
import { useApi } from "@/hooks/use-api";
import { scrollToHash, scrollToSection } from "@/lib/scroll";

/** Words of the hero heading; the two highlighted ones get the gold gradient. */
const HEADING = ["Your", "Journey", "to", "Medical", "Excellence", "Starts", "Here."];
const HIGHLIGHT = new Set(["Medical", "Excellence"]);

/**
 * GSAP scroll effects: background parallax and the filling "How it works" line.
 * GSAP is loaded after the page, and skipped for reduced-motion visitors.
 */
function useScrollEffects() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let revert: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        root.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
          gsap.to(el, { yPercent: Number(el.dataset.parallax), ease: "none", scrollTrigger: { trigger: el.closest("section"), start: "top bottom", end: "bottom top", scrub: true } });
        });
        const line = root.querySelector<HTMLElement>("[data-line]");
        if (line) {
          gsap.fromTo(line, { "--fill": 0 }, { "--fill": 1, ease: "none", scrollTrigger: { trigger: line.parentElement, start: "top 80%", end: "bottom 45%", scrub: true } });
        }
      }, root);
      // Sections grow when the live data arrives, which moves the trigger points.
      const resize = new ResizeObserver(() => ScrollTrigger.refresh());
      resize.observe(root);
      revert = () => {
        resize.disconnect();
        ctx.revert();
      };
    })();
    return () => {
      cancelled = true;
      revert?.();
    };
  }, []);
  return ref;
}

export default function HomeView() {
  const home = useApi<HomeData>("/api/public/home");
  const { data } = home;
  const inst = data?.institution;
  const brand = inst?.shortName ?? "TESTIFY";
  const loading = home.loading && !data;
  const upcoming = (data?.sessions ?? [])
    .filter((s) => !["ended", "completed", "draft"].includes(s.status))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const next = upcoming.find((s) => s.status !== "live");
  const root = useScrollEffects();
  // The splash plays once; it is removed so it does not replay when navigating back.
  const [intro, setIntro] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setIntro(false), 900);
    return () => window.clearTimeout(t);
  }, []);

  // Arriving with a hash (e.g. /#exams from another page): scroll there, then clean the address bar.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash) return;
    const t = window.setTimeout(() => scrollToSection(hash), 500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <MotionProvider>
      {intro && (
        <div className="page-intro" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/testify-logo.png" alt="" width={220} height={157} />
        </div>
      )}
      <ScrollProgress />
      <SiteNav
        inst={inst}
        onHome
        note={next ? `Next examination: ${next.exam.title}, ${new Date(`${next.scheduledDate}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long" })}` : undefined}
      />

      <div ref={root}>
        <section className="xhero" id="home">
          <span className="blob blob-a" data-parallax="40" aria-hidden />
          <span className="blob blob-b" data-parallax="-25" aria-hidden />
          <span className="particles" aria-hidden>
            {Array.from({ length: 18 }, (_, i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * -1.3}s`, animationDuration: `${7 + (i % 5)}s` }} />
            ))}
          </span>
          <div className="container-x grid lg:grid-cols-2 gap-8 items-center">
            <div>
              <span className="xbadge">
                <Sparkle /> YOUR FUTURE STARTS HERE
              </span>
              <h1>
                {HEADING.map((word, i) => (
                  <Fragment key={word}>
                    <span className={`word ${HIGHLIGHT.has(word) ? "gold" : ""}`} style={{ animationDelay: `${0.25 + i * 0.09}s` }}>
                      {word}
                    </span>{" "}
                  </Fragment>
                ))}
              </h1>
              <p className="xlead">Prepare, practice and evaluate your performance with {brand}&apos;s professional online examination platform.</p>
              <div className="flex flex-wrap gap-3 mb-10">
                <Link href="/register" className="btn btn-gold btn-lg btn-shine">
                  Register Now <ArrowRight />
                </Link>
                <a href="#exams" className="btn btn-outline-navy btn-lg" onClick={(e) => scrollToHash(e, "#exams")}>
                  Explore Examinations
                </a>
              </div>
              <div className="xfacts">
                <div>
                  <b>
                    <Counter to={180} />
                  </b>
                  <span>Questions</span>
                </div>
                <div>
                  <b>
                    <Counter to={720} />
                  </b>
                  <span>Total marks</span>
                </div>
                <div>
                  <b>
                    <Counter to={200} />
                  </b>
                  <span>Minutes</span>
                </div>
                <div>
                  <b>+4 / −1</b>
                  <span>Marking</span>
                </div>
              </div>
            </div>
            <Stage3D variant="hero" label="A laptop showing an online examination, with a graduation cap, DNA strand and stethoscope" className="stage-hero" fallback={<HeroArt />} />
          </div>
        </section>

        <StatsBand stats={data?.stats} loading={loading} />
        <AboutSection brand={brand} />
        <ExamsSection sessions={upcoming.slice(0, 3)} loading={loading} error={!!home.error && !data} onRetry={home.refetch} />
        <WhySection brand={brand} />
        <HowSection />
        <SubjectsSection />
        <ShowcaseSection />
        <ResultsSection />
        <FeesSection plans={data?.plans ?? []} />
        <TestimonialsSection items={data?.testimonials ?? []} />
        <FaqSection />
        <ContactSection inst={inst} />
        <FinalCta brand={brand} />
      </div>
      <SiteFooter inst={inst} />
    </MotionProvider>
  );
}
