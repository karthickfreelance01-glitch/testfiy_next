"use client";

import {
  Bell, BookOpen, ChartColumn, ChevronDown, ChevronRight, Clock, ClipboardCheck, ClipboardList, CreditCard, FileHeart,
  FileQuestionMark, Gauge, Globe, IdCard, Layers, LayoutDashboard, ListChecks, LogOut, Mail, Menu, Monitor, Network, Radio,
  Receipt, Settings, ShieldCheck, Trophy, User, UserPlus, Users, Wallet, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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

type NavItem = { heading: string } | { label: string; icon: LucideIcon; href: string; match?: string; permission?: Permission; badge?: "live" | "registrations" | "unread" };

const ADMIN_NAV: NavItem[] = [
  { heading: "Main" },
  { label: "Dashboard", icon: Gauge, href: "/admin/dashboard", permission: "dashboard.view" },
  { heading: "Students" },
  { label: "Student Management", icon: Users, href: "/admin/students", permission: "students.view" },
  { label: "Registration Management", icon: UserPlus, href: "/admin/registrations", permission: "registrations.manage", badge: "registrations" },
  { label: "Payment Management", icon: CreditCard, href: "/admin/payments", permission: "payments.view" },
  { heading: "Question Bank" },
  { label: "Question Bank", icon: FileQuestionMark, href: "/admin/questions", permission: "questions.manage" },
  { label: "Question Categories", icon: Network, href: "/admin/categories", permission: "questions.manage" },
  { heading: "Examinations" },
  { label: "Batch Management", icon: Layers, href: "/admin/batches", permission: "batches.manage" },
  { label: "Examination Management", icon: BookOpen, href: "/admin/exams", permission: "exams.manage" },
  { label: "Live Exam Control", icon: Radio, href: "/admin/live-control", permission: "exams.control", badge: "live" },
  { label: "Exam Monitoring", icon: Monitor, href: "/admin/monitoring", permission: "exams.control" },
  { heading: "Results" },
  { label: "Result Management", icon: ClipboardList, href: "/admin/results", permission: "results.manage" },
  { label: "Scorecard Management", icon: FileHeart, href: "/admin/scorecards", permission: "scorecards.manage" },
  { heading: "Communication" },
  { label: "Notifications", icon: Bell, href: "/admin/notifications" },
  { label: "Email Management", icon: Mail, href: "/admin/emails", permission: "emails.manage" },
  { heading: "System" },
  { label: "Reports", icon: ChartColumn, href: "/admin/reports", permission: "reports.view" },
  { label: "Settings", icon: Settings, href: "/admin/settings" },
];

function studentNav(d: ShellData | undefined): NavItem[] {
  const live = d?.badges.liveSessionId;
  return [
    { heading: "Overview" },
    { label: "Dashboard", icon: LayoutDashboard, href: "/student/dashboard" },
    { label: "My Profile", icon: IdCard, href: "/student/profile" },
    { label: "My Registration", icon: ClipboardCheck, href: "/student/registration" },
    { heading: "Payments" },
    { label: "Payment History", icon: Wallet, href: "/student/payments" },
    { label: "Download Invoice", icon: Receipt, href: d?.links?.invoice ? `/invoice/${encodeURIComponent(d.links.invoice)}` : "/student/payments", match: "/invoice" },
    { heading: "Examination" },
    { label: "My Examination", icon: BookOpen, href: "/student/exams" },
    { label: "Exam Instructions", icon: ListChecks, href: "/student/instructions" },
    { label: "Live Exam", icon: Radio, href: live ? `/student/instructions?session=${live}` : "/student/exams", match: "/exam/", badge: live ? "live" : undefined },
    { heading: "Results" },
    { label: "My Results", icon: Trophy, href: "/student/results" },
    { label: "Download Scorecard", icon: FileHeart, href: d?.links?.scorecard ? `/scorecard/${d.links.scorecard}` : "/student/results", match: "/scorecard" },
    { label: "Notifications", icon: Bell, href: "/student/notifications", badge: "unread" },
  ];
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

export function AppShell({ panel, title, crumb, children, actions }: { panel: "admin" | "student"; title: string; crumb?: string; children: ReactNode; actions?: ReactNode }) {
  const pathname = usePathname();
  const { user, can, logout, loading } = useAuth();
  const shell = useApi<ShellData>(user ? "/api/shell" : null, { pollMs: 30000 });
  const [open, setOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const notifRef = useOutside(notifOpen, () => setNotifOpen(false));
  const userRef = useOutside(userOpen, () => setUserOpen(false));
  const d = shell.data;

  useEffect(() => setOpen(false), [pathname]);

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
          <Brand light href={panel === "admin" ? "/admin/dashboard" : "/student/dashboard"} name={d?.institution.shortName ?? "NEET Model"} sub={d?.institution.tagline ?? "Model Examination"} logoUrl={d?.institution.logoUrl} />
        </div>
        <nav className="sb-nav">
          {visible.map((item, i) =>
            "heading" in item ? (
              <div key={`h${i}`} className="sb-label">
                {item.heading}
              </div>
            ) : (
              <Link key={item.label} href={item.href} className={`sb-link ${pathname === item.href.split("?")[0] || (item.match ? pathname.startsWith(item.match) : pathname.startsWith(item.href.split("?")[0] + "/")) ? "active" : ""}`}>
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
            © {new Date().getFullYear()} {d?.institution.name ?? "NEET Model Examination"} · NEET Model Examination Portal
          </span>
          <span>Independent model test series — not affiliated with NTA</span>
        </footer>
      </div>
    </div>
  );
}
