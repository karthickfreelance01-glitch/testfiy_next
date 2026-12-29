"use client";

import {
  Bell, BookOpenText, Brain, Calculator, CalendarPlus, ChartColumn, ChevronDown, ChevronRight, CircleQuestionMark, ClipboardCheck, ClipboardList,
  ClipboardPlus, Clock, CreditCard, FileBadge, FileText, FileUp, Gauge, Globe, IdCard, ImageUp, Layers, LayoutDashboard, LogOut, Mails, Megaphone,
  Menu, Monitor, Network, NotebookText, RadioTower, Search, Settings, ShieldCheck, SquarePlus, Trophy, User, UserPlus, Users, Wallet, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useApi, useNow } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { ROLE_LABELS, type Permission } from "@/lib/permissions";
import { NamedIcon } from "./icon";
import { useAuth } from "./providers";
import { Avatar, Brand, LoadingBlock } from "./ui";

interface ShellData {
  institution: { name: string; shortName: string; tagline: string; logoUrl: string | null };
  unread: number;
  notifications: { id: number; title: string; message: string; icon: string | null; tone: string | null; link: string | null; readAt: string | null; createdAt: string }[];
  badges: { pendingRegistrations?: number; liveSessions?: number; liveSessionId?: number | null };
  links?: { invoice: string | null; scorecard: number | null };
}

type NavItem =
  | { heading: string }
  | { label: string; icon: LucideIcon; href: string; also?: string[]; permission?: Permission; badge?: "live" | "registrations" | "unread" };

const ADMIN_NAV: NavItem[] = [
  { heading: "Main" },
  { label: "Dashboard", icon: Gauge, href: "/admin/dashboard", permission: "dashboard.view" },
  { label: "Student Management", icon: Users, href: "/admin/students", permission: "students.view" },
  { label: "Registration Management", icon: UserPlus, href: "/admin/registrations", permission: "registrations.manage", badge: "registrations" },
  { label: "Payment Management", icon: CreditCard, href: "/admin/payments", permission: "payments.view" },
  { heading: "Question Bank" },
  { label: "Question Bank", icon: CircleQuestionMark, href: "/admin/questions", permission: "questions.manage" },
  { label: "Add Questions", icon: SquarePlus, href: "/admin/questions/add", permission: "questions.manage" },
  { label: "Question PDFs", icon: FileText, href: "/admin/questions/pdfs", permission: "questions.manage" },
  { label: "Question Images", icon: ImageUp, href: "/admin/questions/images", permission: "questions.manage" },
  { label: "Import Questions", icon: FileUp, href: "/admin/questions/import", permission: "questions.manage" },
  { label: "Categories", icon: Network, href: "/admin/categories", permission: "questions.manage" },
  { heading: "Exam Management" },
  { label: "Batch Management", icon: Layers, href: "/admin/batches", permission: "batches.manage" },
  { label: "Examination Scheduling", icon: CalendarPlus, href: "/admin/exams/schedule", permission: "exams.manage" },
  { label: "Examination Management", icon: ClipboardPlus, href: "/admin/exams", also: ["/admin/exams/questions"], permission: "exams.manage" },
  { label: "Live Exam Control", icon: RadioTower, href: "/admin/live-control", permission: "exams.control", badge: "live" },
  { label: "Exam Monitoring", icon: Monitor, href: "/admin/monitoring", permission: "exams.control" },
  { heading: "Result Management" },
  { label: "Result Calculation", icon: Calculator, href: "/admin/results/calculation", permission: "results.manage" },
  { label: "Review Results", icon: ClipboardCheck, href: "/admin/results", also: ["/admin/results/answers"], permission: "results.manage" },
  { label: "Publish Results", icon: Megaphone, href: "/admin/results/publish", permission: "results.manage" },
  { label: "Scorecard Management", icon: FileBadge, href: "/admin/scorecards", permission: "scorecards.manage" },
  { heading: "System" },
  { label: "Notifications", icon: Bell, href: "/admin/notifications", badge: "unread" },
  { label: "Email Management", icon: Mails, href: "/admin/emails", permission: "emails.manage" },
  { label: "Reports", icon: ChartColumn, href: "/admin/reports", permission: "reports.view" },
  { label: "Settings", icon: Settings, href: "/admin/settings" },
];

function studentNav(d: ShellData | undefined): NavItem[] {
  return [
    { label: "Dashboard", icon: LayoutDashboard, href: "/student/dashboard" },
    { label: "My Profile", icon: IdCard, href: "/student/profile" },
    { label: "My Registration", icon: ClipboardList, href: "/student/registration" },
    { label: "Payment History", icon: Wallet, href: "/student/payments", also: ["/invoice"] },
    { label: "My Examinations", icon: NotebookText, href: "/student/exams", also: ["/student/instructions", "/exam/"], badge: d?.badges.liveSessionId ? "live" : undefined },
    { label: "Question Bank", icon: BookOpenText, href: "/student/question-bank" },
    { label: "Question Practice", icon: Brain, href: "/student/practice" },
    { label: "My Results", icon: Trophy, href: "/student/results" },
    { label: "Notifications", icon: Bell, href: "/student/notifications", badge: "unread" },
    { label: "Download Scorecard", icon: FileBadge, href: d?.links?.scorecard ? `/scorecard/${d.links.scorecard}` : "/student/results", also: ["/scorecard"] },
  ];
}

/** Top bar search: jumps to a page, or searches students and questions (admin). */
function Finder({ panel, nav }: { panel: "admin" | "student"; nav: NavItem[] }) {
  const router = useRouter();
  const { can } = useAuth();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const ref = useOutside(open, () => setOpen(false));
  const term = q.trim().toLowerCase();
  const hits: { label: string; href: string; icon: LucideIcon }[] = [];
  if (term.length >= 2) {
    for (const i of nav) if ("href" in i && i.label.toLowerCase().includes(term)) hits.push({ label: i.label, href: i.href, icon: i.icon });
    if (panel === "admin") {
      if (can("students.view")) hits.push({ label: `Students matching “${q.trim()}”`, href: `/admin/students?q=${encodeURIComponent(q.trim())}`, icon: Users });
      if (can("questions.manage")) hits.push({ label: `Questions matching “${q.trim()}”`, href: `/admin/questions?q=${encodeURIComponent(q.trim())}`, icon: CircleQuestionMark });
    }
  }
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };
  return (
    <div className="tb-search hidden md:block" ref={ref}>
      <Search />
      <input
        value={q}
        aria-label="Search"
        placeholder={panel === "admin" ? "Search pages, students, questions" : "Search pages"}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && hits[0]) go(hits[0].href);
          if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && term.length >= 2 && (
        <div className="dropdown find-dd">
          {hits.length ? (
            hits.map((h) => (
              <button key={h.href + h.label} type="button" className="dropdown-item" onClick={() => go(h.href)}>
                <h.icon /> <span className="truncate">{h.label}</span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-ink-3">No page matches.</div>
          )}
        </div>
      )}
    </div>
  );
}

function ServerClock() {
  const now = useNow(1000);
  return (
    <span className="pill pill-green hidden xl:inline-flex">
      <Clock /> {new Date(now).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", second: "2-digit" })} IST
    </span>
  );
}

function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open, close]);
  return ref;
}

/** Each page mounts its own shell, so the last sidebar data is kept to draw the next one at once. */
let lastShell: { userId: number; data: ShellData } | null = null;

export function AppShell({ panel, title, crumb, children, actions }: { panel: "admin" | "student"; title: string; crumb?: string; children: ReactNode; actions?: ReactNode }) {
  const pathname = usePathname();
  const { user, can, logout, loading } = useAuth();
  const shell = useApi<ShellData>(user ? "/api/shell" : null, { pollMs: 30000 });
  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const notifRef = useOutside(notifOpen, () => setNotifOpen(false));
  const userRef = useOutside(userOpen, () => setUserOpen(false));
  const d = shell.data ?? (user && lastShell?.userId === user.id ? lastShell.data : undefined);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (user && shell.data) lastShell = { userId: user.id, data: shell.data };
  }, [user, shell.data]);

  const nav = panel === "admin" ? ADMIN_NAV.filter((i) => !("permission" in i) || !i.permission || can(i.permission)) : studentNav(d);
  // Drop headings that have no visible links under them.
  const visible = nav.filter((item, idx) => {
    if (!("heading" in item)) return true;
    const next = nav[idx + 1];
    return next && !("heading" in next);
  });

  const roleLine = user ? (panel === "admin" ? ROLE_LABELS[user.role] : user.student?.regNo ?? "Student") : "";
  const notifsUrl = panel === "admin" ? "/admin/notifications" : "/student/notifications";

  const markAll = async () => {
    await http.post("/api/notifications/read").catch(() => {});
    void shell.reload();
  };

  const badgeFor = (b?: string) => {
    if (b === "live" && (panel === "student" || (d?.badges.liveSessions ?? 0) > 0)) return <span className="badge-live">LIVE</span>;
    if (b === "registrations" && d?.badges.pendingRegistrations) return <span className="badge-mini">{d.badges.pendingRegistrations}</span>;
    if (b === "unread" && d?.unread) return <span className="badge-mini">{d.unread}</span>;
    return null;
  };

  return (
    <div className="app-body">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="sb-brand">
          {/* Blank until the institution's logo is known, so the default artwork does not flash first. */}
          {d || shell.error ? (
            <Brand light href={panel === "admin" ? "/admin/dashboard" : "/student/dashboard"} name={d?.institution.shortName} sub={d?.institution.tagline} logoUrl={d?.institution.logoUrl} />
          ) : (
            <div className="h-[42px]" aria-hidden />
          )}
        </div>
        <nav className="sb-nav">
          {visible.map((item, i) =>
            "heading" in item ? (
              <div key={`h${i}`} className="sb-label">
                {item.heading}
              </div>
            ) : (
              <Link key={item.label} href={item.href} className={`sb-link ${pathname === item.href.split("?")[0] || item.also?.some((a) => pathname.startsWith(a)) ? "active" : ""}`}>
                <item.icon />
                <span>{item.label}</span>
                {badgeFor(item.badge)}
              </Link>
            )
          )}
        </nav>
        <div className="sb-foot">
          <div className="sb-user">
            <Avatar name={user?.name ?? "?"} color={user?.avatarColor} src={user?.student?.photoPath ? `/api/files/${user.student.photoPath}` : null} />
            <div className="min-w-0 flex-1">
              <div className="n truncate">{user?.name}</div>
              <div className="r truncate">{roleLine}</div>
            </div>
            <button type="button" title="Logout" onClick={() => void logout()}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
      <div className={`sb-backdrop ${open ? "show" : ""}`} onClick={() => setOpen(false)} />

      <div className="main">
        <header className="topbar no-print">
          <button type="button" className="tb-btn lg:hidden" onClick={() => setOpen(true)} aria-label="Menu">
            <Menu />
          </button>
          <div className="mr-auto min-w-0">
            <div className="crumb flex items-center gap-1">
              {crumb ?? (panel === "admin" ? "Admin" : "Student")} <ChevronRight className="w-3 h-3" /> {title}
            </div>
            <h1 className="page-title truncate">{title}</h1>
          </div>
          {actions}
          <Finder panel={panel} nav={visible} />
          <ServerClock />
          <div className="relative" ref={notifRef}>
            <button type="button" className="tb-btn" aria-label="Notifications" onClick={() => setNotifOpen((v) => !v)}>
              <Bell />
              {!!d?.unread && <span className="dot" />}
            </button>
            {notifOpen && (
              <div className="dropdown notif-dd">
                <div className="flex justify-between items-center px-4 py-2.5 border-b border-line">
                  <b className="font-head">Notifications</b>
                  <button type="button" className="btn-link text-sm" onClick={markAll}>
                    Mark all read
                  </button>
                </div>
                {d?.notifications.length ? (
                  d.notifications.map((n) => (
                    <Link key={n.id} href={n.link || notifsUrl} className={`notif-item ${n.readAt ? "" : "unread"}`} onClick={() => setNotifOpen(false)}>
                      <span className={`ni ico-${n.tone ?? "navy"}`}>
                        <NamedIcon name={n.icon} />
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-ink">{n.title}</div>
                        <div className="text-ink-3 line-clamp-2">{n.message}</div>
                        <small className="text-ink-3">{timeAgo(n.createdAt)}</small>
                      </div>
                    </Link>
                  ))
                ) : (
                  <div className="p-6 text-center text-ink-3 text-sm">No notifications yet.</div>
                )}
                <Link href={notifsUrl} className="block text-center py-2 text-sm font-semibold" onClick={() => setNotifOpen(false)}>
                  View all notifications
                </Link>
              </div>
            )}
          </div>
          <div className="relative" ref={userRef}>
            <button type="button" className="flex items-center gap-2" onClick={() => setUserOpen((v) => !v)}>
              <Avatar name={user?.name ?? "?"} color={user?.avatarColor} src={user?.student?.photoPath ? `/api/files/${user.student.photoPath}` : null} />
              <ChevronDown className="w-3.5 h-3.5 text-ink-3 hidden sm:inline" />
            </button>
            {userOpen && (
              <div className="dropdown" onClick={() => setUserOpen(false)}>
                <div className="px-3 py-2">
                  <div className="font-bold text-ink">{user?.name}</div>
                  <small className="text-ink-3">{roleLine}</small>
                </div>
                <hr className="border-line my-1" />
                {panel === "admin" ? (
                  <>
                    <Link className="dropdown-item" href="/admin/settings?tab=account">
                      <User /> Account settings
                    </Link>
                    <Link className="dropdown-item" href="/admin/settings?tab=account">
                      <ShieldCheck /> Change password
                    </Link>
                  </>
                ) : (
                  <>
                    <Link className="dropdown-item" href="/student/profile">
                      <User /> My profile
                    </Link>
                    <Link className="dropdown-item" href="/student/profile?tab=security">
                      <ShieldCheck /> Change password
                    </Link>
                  </>
                )}
                <Link className="dropdown-item" href="/">
                  <Globe /> Visit website
                </Link>
                <hr className="border-line my-1" />
                <button type="button" className="dropdown-item danger" onClick={() => void logout()}>
                  <LogOut /> Logout
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="content">{loading && !user ? <LoadingBlock /> : children}</main>
        <footer className="app-footer no-print">
          <span>
            © {new Date().getFullYear()} {d?.institution.name ?? "TESTIFY"} · Online Examination & Assessment Platform
          </span>
          <span>Independent model test series — not affiliated with NTA</span>
        </footer>
      </div>
    </div>
  );
}
