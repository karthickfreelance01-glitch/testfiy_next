"use client";

import { Bell, CheckCheck } from "lucide-react";
import Link from "next/link";
import { useApi, useAction } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { NamedIcon } from "@/components/icon";
import { useToast } from "@/components/providers";
import { Async, Card, EmptyState, Spinner } from "@/components/ui";

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  icon: string | null;
  tone: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

/** Full notification list with mark-one / mark-all read (student and admin panels). */
export function NotificationList({ title = "All notifications", className = "max-w-[880px]" }: { title?: string; className?: string }) {
  const state = useApi<{ items: NotificationItem[]; unread: number }>("/api/notifications?limit=200");
  const toast = useToast();
  const { run, busy } = useAction();

  const markAll = () =>
    run("all", async () => {
      await http.post("/api/notifications/read", {});
      state.setData((d) => (d ? { unread: 0, items: d.items.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) } : d));
      toast.success("All notifications marked as read");
    });
  const markOne = (id: number) => {
    state.setData((d) => (d ? { unread: Math.max(0, d.unread - 1), items: d.items.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)) } : d));
    void http.post("/api/notifications/read", { id }).catch(() => {});
  };

  return (
    <Card
      className={className}
      noBody
      title={
        <h5>
          {title}
          {state.data?.unread ? <span className="text-sm text-ink-3 font-normal"> · {state.data.unread} unread</span> : null}
        </h5>
      }
      actions={
        <button type="button" className="btn btn-ghost btn-sm" disabled={!state.data?.unread || busy === "all"} onClick={() => void markAll()}>
          {busy === "all" ? <Spinner /> : <CheckCheck />} Mark all as read
        </button>
      }
    >
      <Async state={state}>
        {(d) =>
          d.items.length === 0 ? (
            <EmptyState icon={Bell} title="No notifications" message="You're all caught up." />
          ) : (
            <div>
              {d.items.map((n) => {
                const body = (
                  <>
                    <span className={`ico ico-${n.tone ?? "navy"} !w-10 !h-10 shrink-0`}>
                      <NamedIcon name={n.icon} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between gap-3">
                        <b className="text-sm">{n.title}</b>
                        <small className="text-ink-3 whitespace-nowrap">{timeAgo(n.createdAt)}</small>
                      </div>
                      <div className="text-sm text-ink-2">{n.message}</div>
                    </div>
                    {!n.readAt && <span className="w-2 h-2 rounded-full bg-rose shrink-0 mt-2" aria-label="Unread" />}
                  </>
                );
                const cls = `flex gap-4 px-5 py-4 border-b border-line last:border-0 ${n.readAt ? "" : "bg-navy-50/60"}`;
                return n.link ? (
                  <Link key={n.id} href={n.link} className={`${cls} hover:bg-bg !no-underline text-ink`} onClick={() => !n.readAt && markOne(n.id)}>
                    {body}
                  </Link>
                ) : (
                  <button key={n.id} type="button" className={`${cls} w-full text-left hover:bg-bg`} onClick={() => !n.readAt && markOne(n.id)}>
                    {body}
                  </button>
                );
              })}
            </div>
          )
        }
      </Async>
    </Card>
  );
}
