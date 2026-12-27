/**
 * Role-based permissions. Shared by the API (enforcement) and the admin
 * sidebar (hiding links a role cannot use). Admin roles come from the
 * prototype's Settings > Admin users: Super admin, Exam controller, Accounts.
 */
export type Role = "super_admin" | "exam_controller" | "accounts" | "student";

export type Permission =
  | "dashboard.view"
  | "students.view"
  | "students.manage"
  | "registrations.manage"
  | "payments.view"
  | "payments.manage"
  | "questions.manage"
  | "batches.manage"
  | "exams.manage"
  | "exams.control"
  | "results.manage"
  | "scorecards.manage"
  | "notifications.send"
  | "emails.manage"
  | "reports.view"
  | "settings.manage";

const ALL: Permission[] = [
  "dashboard.view",
  "students.view",
  "students.manage",
  "registrations.manage",
  "payments.view",
  "payments.manage",
  "questions.manage",
  "batches.manage",
  "exams.manage",
  "exams.control",
  "results.manage",
  "scorecards.manage",
  "notifications.send",
  "emails.manage",
  "reports.view",
  "settings.manage",
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  super_admin: ALL,
  exam_controller: [
    "dashboard.view",
    "students.view",
    "students.manage",
    "registrations.manage",
    "questions.manage",
    "batches.manage",
    "exams.manage",
    "exams.control",
    "results.manage",
    "scorecards.manage",
    "notifications.send",
    "emails.manage",
    "reports.view",
  ],
  accounts: [
    "dashboard.view",
    "students.view",
    "registrations.manage",
    "payments.view",
    "payments.manage",
    "emails.manage",
    "reports.view",
  ],
  student: [],
};

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super admin",
  exam_controller: "Exam controller",
  accounts: "Accounts",
  student: "Student",
};

export function can(role: Role | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export const isAdminRole = (role: Role | undefined | null) =>
  role === "super_admin" || role === "exam_controller" || role === "accounts";
