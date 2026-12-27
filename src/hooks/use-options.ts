"use client";

import { useApi } from "./use-api";

export interface AdminOptions {
  batches: { id: number; code: string; name: string; capacity: number; status: string }[];
  exams: { id: number; code: string; title: string }[];
  plans: { id: number; code: string; name: string; price: number }[];
  subjects: { id: number; code: string; name: string; shortName: string; icon: string | null; tone: string | null; topics: { id: number; name: string; classLevel: string; isActive: boolean }[] }[];
  sessions: {
    id: number;
    status: string;
    resultStatus: string;
    scheduledDate: string;
    startTime: string;
    endTime: string;
    label: string;
    exam: { id: number; code: string; title: string } | null;
    batch: { id: number; code: string; name: string } | null;
  }[];
  genders: string[];
  categories: string[];
  states: string[];
}

/** Shared select options for admin forms (batches, exams, plans, subjects, sessions, enums). */
export function useAdminOptions() {
  return useApi<AdminOptions>("/api/admin/options");
}
