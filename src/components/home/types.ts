import type { Institution } from "@/components/site";

export interface Plan {
  id: number;
  code: string;
  name: string;
  description: string | null;
  price: number;
  examsIncluded: number;
  features: string[] | null;
  isFeatured: boolean;
}

export interface UpSession {
  id: number;
  exam: {
    code: string;
    title: string;
    durationMinutes: number;
    syllabus: string | null;
    positiveMarks: number;
    negativeMarks: number;
    totalQuestions: number;
    totalMarks: number;
    subjects: { code: string; name: string; questionCount: number }[];
  };
  batch: { code: string; name: string; capacity: number; enrolled: number };
  scheduledDate: string;
  startTime: string;
  endTime: string;
  status: string;
  registrationOpen: boolean;
}

export interface Testimonial {
  name: string;
  exam: string;
  review: string;
  photoUrl: string | null;
}

export interface HomeData {
  institution: Institution;
  plans: Plan[];
  sessions: UpSession[];
  /** Null when the administrator has hidden the statistics. */
  stats: { students: number; questions: number; exams: number; assessments: number } | null;
  testimonials: Testimonial[];
}

export const pad = (n: number) => String(Math.max(0, n)).padStart(2, "0");
export const sessionStart = (s: UpSession) => new Date(`${s.scheduledDate}T${(s.startTime || "00:00").slice(0, 5)}:00+05:30`).getTime();
export const formatDuration = (min: number) => `${Math.floor(min / 60)}h ${pad(min % 60)}m`;

export type Phase = "live" | "upcoming" | "ended";
export const phaseOf = (s: UpSession): Phase => (s.status === "live" ? "live" : s.status === "ended" || s.status === "completed" ? "ended" : "upcoming");
