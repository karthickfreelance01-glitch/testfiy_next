"use client";

import { AppShell } from "@/components/app-shell";
import { NotificationList } from "@/components/notification-list";

export default function StudentNotifications() {
  return (
    <AppShell panel="student" title="Notifications">
      <NotificationList />
    </AppShell>
  );
}
