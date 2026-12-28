"use client";

import {
  AlarmClock, BadgeCheck, Bell, Bug, Calendar, CalendarClock, CircleAlert, CircleCheck, CircleStop, CreditCard, Droplet, FileText,
  Flag, Flower, IndianRupee, Megaphone, MessageSquare, OctagonX, Radio, RotateCw, Send, Trophy, Undo2, UserCheck, UserPlus,
  UserX, Users, WifiOff, Zap, type LucideIcon, type LucideProps,
} from "lucide-react";

/** Icons stored by name in the database (notifications, subjects). */
const ICONS: Record<string, LucideIcon> = {
  "alarm-clock": AlarmClock, "badge-check": BadgeCheck, bell: Bell, bug: Bug, calendar: Calendar, "calendar-clock": CalendarClock,
  "circle-alert": CircleAlert, "circle-check": CircleCheck, "circle-stop": CircleStop, "credit-card": CreditCard, droplet: Droplet, "file-text": FileText,
  flag: Flag, flower: Flower, "indian-rupee": IndianRupee, megaphone: Megaphone, "message-square": MessageSquare, "octagon-x": OctagonX,
  radio: Radio, "rotate-cw": RotateCw, send: Send, trophy: Trophy, "undo-2": Undo2, "user-check": UserCheck, "user-plus": UserPlus,
  "user-x": UserX, users: Users, "wifi-off": WifiOff, zap: Zap,
};

export function NamedIcon({ name, ...p }: { name: string | null | undefined } & Omit<LucideProps, "name">) {
  const I = (name && ICONS[name]) || Bell;
  return <I {...p} />;
}
