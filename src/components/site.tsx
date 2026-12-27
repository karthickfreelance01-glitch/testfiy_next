"use client";

import { ArrowRight, ArrowUp, LogIn, Mail, Megaphone, Menu, Phone, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useApi } from "@/hooks/use-api";
import { scrollToHash } from "@/lib/scroll";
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
}

export function useInstitution() {
  return useApi<Institution>("/api/public/settings").data;
}

const LINKS = [
  ["#home", "Home"],
  ["#exams", "Examinations"],
  ["#rules", "Instructions"],
  ["#features", "Features"],
  ["#pricing", "Fees"],
  ["#faq", "FAQ"],
  ["#contact", "Contact"],
] as const;

export function SiteNav({ inst, onHome }: { inst?: Institution; onHome?: boolean }) {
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
  return (
    <>
      <div className="topstrip hidden md:block">
        <div className="container-x flex justify-between gap-4">
          <div className="flex gap-6">
            {inst?.phone && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" /> {inst.phone}
              </span>
            )}
            {inst?.email && (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> {inst.email}
              </span>
            )}
          </div>
          {inst?.announcement && (
            <span className="inline-flex items-center gap-1.5 truncate">
              <Megaphone className="w-3.5 h-3.5" /> {inst.announcement}
            </span>
          )}
        </div>
      </div>
      <nav className={`site-nav py-2 ${scrolled ? "scrolled" : ""}`}>
        <div className="container-x flex items-center gap-4 flex-wrap lg:flex-nowrap">
          <Brand name={inst?.shortName ?? "NEET Model"} sub={inst?.tagline ?? "Model Examination"} logoUrl={inst?.logoUrl} />
          <button type="button" className={`nav-toggle ml-auto lg:hidden ${open ? "open" : ""}`} onClick={() => setOpen((v) => !v)} aria-label="Menu" aria-expanded={open}>
            <Menu className="i-open w-6 h-6" />
            <X className="i-close w-6 h-6" />
          </button>
          <div className={`nav-collapse ${open ? "open" : ""}`}>
            <div className="nav-collapse-inner">
              <ul className="flex flex-col lg:flex-row lg:mx-auto gap-1 pt-2 lg:pt-0">
                {LINKS.map(([href, label]) => (
                  <li key={href}>
                    {onHome ? (
                      <a
                        className={`nav-link ${active === href ? "active" : ""}`}
                        href={href}
                        onClick={(e) => {
                          setOpen(false);
                          scrollToHash(e, href);
                          setActive(href);
                        }}
                        aria-current={active === href ? "location" : undefined}
                      >
                        {label}
                      </a>
                    ) : (
                      <Link className="nav-link" href={`/${href}`} onClick={() => setOpen(false)}>
                        {label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
              <div className="flex gap-2 pb-3 lg:pb-0">
                {user ? (
                  <Link href={home} className="btn btn-hx">
                    My dashboard <ArrowRight />
                  </Link>
                ) : (
                  <>
                    <Link href="/login" className="btn btn-glass">
                      <LogIn /> Login
                    </Link>
                    <Link href="/register" className="btn btn-hx">
                      Register Now <ArrowRight />
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </nav>
    </>
  );
}

export function SiteFooter({ inst }: { inst?: Institution }) {
  return (
    <footer className="site-footer">
      <div className="container-x">
        <div className="grid grid-cols-2 lg:grid-cols-12 gap-8">
          <div className="col-span-2 lg:col-span-4">
            <Brand light name={inst?.shortName ?? "NEET Model"} sub={inst?.tagline ?? "Model Examination"} logoUrl={inst?.logoUrl} />
            <p className="mt-4">Full-length NEET (UG) model examinations, run live with server-controlled timing and automatic evaluation.</p>
            {inst?.address && <p className="mt-3 text-[0.82rem]">{inst.address}</p>}
          </div>
          <FooterCol title="Examination" links={[["/#exams", "Schedule"], ["/#rules", "Instructions"], ["/#pricing", "Fees"], ["/verify", "Verify scorecard"]]} />
          <FooterCol title="Students" links={[["/register", "Register"], ["/login", "Student login"], ["/forgot-password", "Forgot password"], ["/#faq", "FAQ"]]} />
          <FooterCol title="Policies" links={[["/#faq", "Terms & conditions"], ["/#faq", "Privacy policy"], ["/#faq", "Refund policy"]]} />
          <FooterCol title="Admin" links={[["/login?as=admin", "Admin login"], ["/#contact", "Support"]]} />
        </div>
        <div className="footer-bottom flex flex-wrap justify-between gap-2">
          <span>
            © {new Date().getFullYear()} {inst?.name ?? "NEET Model Examination"}. All rights reserved.
          </span>
          <span>Independent model test series — not affiliated with the National Testing Agency (NTA).</span>
          <Link href="/#home" className="inline-flex items-center gap-1.5 font-semibold" onClick={(e) => window.location.pathname === "/" && scrollToHash(e, "#home")}>
            Back to top <ArrowUp className="w-3.5 h-3.5" />
          </Link>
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
