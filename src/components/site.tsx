"use client";

import { AnimatePresence, m } from "framer-motion";
import { ArrowRight, ArrowUp, Mail, Megaphone, Phone } from "lucide-react";
import Link from "next/link";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useApi } from "@/hooks/use-api";
import { scrollToHash, scrollToSection } from "@/lib/scroll";
import { MotionProvider } from "./home/motion";
import { useAuth } from "./providers";
import { Brand } from "./ui";

export interface Institution {
  name: string;
  shortName: string;
  tagline: string;
  portalTitle?: string;
  email: string;
  phone: string;
  address: string;
  announcement?: string | null;
  logoUrl: string | null;
  social?: { facebook: string; instagram: string; youtube: string; x: string; linkedin: string };
}

export function useInstitution() {
  return useApi<Institution>("/api/public/settings").data;
}

const LINKS = [
  ["#home", "Home"],
  ["#about", "About Us"],
  ["#exams", "Examinations"],
  ["#features", "Features"],
  ["#how", "How It Works"],
  ["#contact", "Contact"],
] as const;

export function SiteNav({ inst, onHome, note }: { inst?: Institution; onHome?: boolean; note?: string }) {
  const { user, home } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState("#home");
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 10);
    h();
    window.addEventListener("scroll", h, { passive: true });
    return () => window.removeEventListener("scroll", h);
  }, []);
  // Highlight the nav link of the section that is currently in view (home page only).
  useEffect(() => {
    if (!onHome || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(`#${e.target.id}`);
      },
      { rootMargin: "-40% 0px -55% 0px" }
    );
    for (const [href] of LINKS) {
      const el = document.getElementById(href.slice(1));
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [onHome]);

  const news = [note, inst?.announcement, inst?.tagline ?? "Learn. Practice. Achieve."].filter(Boolean) as string[];

  const link = (href: string, label: string) =>
    onHome ? (
      <a
        className={`nav-link ${active === href ? "active" : ""}`}
        href={href}
        onClick={(e) => {
          setActive(href);
          if (!open) return scrollToHash(e, href);
          // Let the mobile menu close first, or the target position is off by its height.
          e.preventDefault();
          setOpen(false);
          window.setTimeout(() => scrollToSection(href), 320);
        }}
        aria-current={active === href ? "location" : undefined}
      >
        {label}
      </a>
    ) : (
      <Link className="nav-link" href={`/${href}`} onClick={() => setOpen(false)}>
        {label}
      </Link>
    );

  const actions = user ? (
    <Link href={home} className="btn btn-gold btn-shine">
      My dashboard <ArrowRight />
    </Link>
  ) : (
    <>
      <Link href="/login" className="btn btn-outline-navy">
        Student Login
      </Link>
      <Link href="/register" className="btn btn-gold btn-shine">
        Register Now
      </Link>
    </>
  );

  return (
    <MotionProvider>
      <div className="topstrip">
        <div className="container-x flex items-center gap-5">
          {inst?.phone && (
            <a className="hidden md:inline-flex items-center gap-1.5 shrink-0" href={`tel:${inst.phone.replace(/\s/g, "")}`}>
              <Phone className="w-3.5 h-3.5" /> {inst.phone}
            </a>
          )}
          {inst?.email && (
            <a className="hidden md:inline-flex items-center gap-1.5 shrink-0" href={`mailto:${inst.email}`}>
              <Mail className="w-3.5 h-3.5" /> {inst.email}
            </a>
          )}
          <div className="ticker">
            <div className="ticker-track">
              {[0, 1].map((copy) => (
                <span key={copy} aria-hidden={copy === 1}>
                  {news.map((n) => (
                    <em key={n}>
                      <Megaphone className="w-3.5 h-3.5" /> {n}
                    </em>
                  ))}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <nav className={`site-nav ${scrolled ? "scrolled" : ""}`}>
        <div className="container-x flex items-center gap-4">
          <Brand name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
          <ul className="hidden min-[1200px]:flex mx-auto gap-1">
            {LINKS.map(([href, label]) => (
              <li key={href}>{link(href, label)}</li>
            ))}
          </ul>
          <div className="hidden min-[1200px]:flex gap-2">{actions}</div>
          <button type="button" className={`burger ml-auto min-[1200px]:hidden ${open ? "open" : ""}`} onClick={() => setOpen((v) => !v)} aria-label="Menu" aria-expanded={open}>
            <span />
            <span />
            <span />
          </button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <m.div className="mobile-menu min-[1200px]:hidden" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }}>
              <ul className="container-x grid gap-1 pt-2">
                {LINKS.map(([href, label], i) => (
                  <m.li key={href} initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}>
                    {link(href, label)}
                  </m.li>
                ))}
              </ul>
              <div className="container-x flex flex-wrap gap-2 py-3" onClick={() => setOpen(false)}>
                {actions}
              </div>
            </m.div>
          )}
        </AnimatePresence>
      </nav>
    </MotionProvider>
  );
}

const SOCIAL = [
  ["facebook", "Facebook", <path key="p" d="M14 8h3V4h-3a4 4 0 0 0-4 4v2H7v4h3v7h4v-7h3l1-4h-4V8z" />],
  ["instagram", "Instagram", <path key="p" d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm0 2a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm5 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm4.5-3.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2z" />],
  ["youtube", "YouTube", <path key="p" d="M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zm5 4v6l5-3z" />],
  ["x", "X", <path key="p" d="M3 3h5l4.5 6L18 3h3l-7 8 7.5 10h-5l-5-6.7L6 21H3l7.3-8.4z" />],
  ["linkedin", "LinkedIn", <path key="p" d="M4 9h4v12H4zM6 3a2.3 2.3 0 1 1 0 4.6A2.3 2.3 0 0 1 6 3zm4 6h4v1.8C14.700 9.600 16 8.800 17.600 8.800 20.500 8.800 21 10.800 21 13.600V21h-4v-6.600c0-1.500-.300-2.600-1.700-2.600-1.600 0-1.300 1.700-1.300 2.900V21h-4z" />],
] as const;

/** The year is read in the browser, inside its own boundary, so the rest of the page can be prerendered. */
function Year() {
  return <>{new Date().getFullYear()}</>;
}

export function SiteFooter({ inst }: { inst?: Institution }) {
  const social = SOCIAL.filter(([key]) => inst?.social?.[key]);
  return (
    <footer className="site-footer">
      <div className="container-x">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-8">
          <div className="col-span-2 lg:col-span-4">
            <Brand light name={inst?.shortName ?? "TESTIFY"} sub={inst?.tagline ?? "Learn. Practice. Achieve."} logoUrl={inst?.logoUrl} />
            <p className="mt-4 text-gold-light font-semibold">{inst?.tagline ?? "Learn. Practice. Achieve."}</p>
            <p>An online examination and assessment platform for medical entrance students, with live model examinations, automatic evaluation and verifiable scorecards.</p>
            {!!social.length && (
              <div className="social mt-4">
                {social.map(([key, label, icon]) => (
                  <a key={key} href={inst!.social![key]} target="_blank" rel="noreferrer" aria-label={label}>
                    <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden>
                      {icon}
                    </svg>
                  </a>
                ))}
              </div>
            )}
          </div>
          <FooterCol title="Quick Links" links={[["/#home", "Home"], ["/#about", "About us"], ["/#features", "Features"], ["/#how", "How it works"]]} />
          <FooterCol title="Examinations" links={[["/#exams", "Upcoming"], ["/#subjects", "Subjects"], ["/#fees", "Fees"], ["/verify", "Verify a scorecard"]]} />
          <FooterCol title="Student Support" links={[["/register", "Register now"], ["/login", "Student login"], ["/forgot-password", "Forgot password"], ["/#faq", "FAQ"], ["/login?as=admin", "Admin login"]]} />
          <div className="lg:col-span-2 min-w-0">
            <h6>Contact</h6>
            <ul>
              {inst?.phone && (
                <li>
                  <a href={`tel:${inst.phone.replace(/\s/g, "")}`}>{inst.phone}</a>
                </li>
              )}
              {inst?.email && (
                <li className="break-all">
                  <a href={`mailto:${inst.email}`}>{inst.email}</a>
                </li>
              )}
              {inst?.address && <li>{inst.address}</li>}
            </ul>
          </div>
        </div>
        <div className="footer-bottom flex flex-wrap justify-between gap-3">
          <span>
            ©{" "}
            <Suspense fallback={null}>
              <Year />
            </Suspense>{" "}
            {inst?.name ?? "TESTIFY"}. All rights reserved.
          </span>
          <span className="flex flex-wrap gap-4">
            <Link href="/policies#privacy">Privacy Policy</Link>
            <Link href="/policies#terms">Terms and Conditions</Link>
            <Link href="/policies#refund">Refunds</Link>
            <Link href="/#home" className="inline-flex items-center gap-1.5 font-semibold" onClick={(e) => window.location.pathname === "/" && scrollToHash(e, "#home")}>
              Back to top <ArrowUp className="w-3.5 h-3.5" />
            </Link>
          </span>
          <span className="w-full">Independent model test series. Not affiliated with the National Testing Agency (NTA).</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="lg:col-span-2">
      <h6>{title}</h6>
      <ul>
        {links.map(([href, label]) => (
          <li key={label}>
            <Link href={href} onClick={(e) => href.startsWith("/#") && window.location.pathname === "/" && scrollToHash(e, href)}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Simple centred layout used by payment / verify / password pages. */
export function PublicShell({ children, narrow }: { children: ReactNode; narrow?: boolean }) {
  const inst = useInstitution();
  return (
    <div className="min-h-screen flex flex-col bg-bg">
      <SiteNav inst={inst} />
      <main className={`flex-1 w-full mx-auto px-4 py-10 ${narrow ? "max-w-xl" : "max-w-5xl"}`}>{children}</main>
      <SiteFooter inst={inst} />
    </div>
  );
}
