# NEET Model Examination Portal (Next.js + PostgreSQL)

Migration of the Laravel NEET Exam Portal prototype to **Next.js (App Router) + TypeScript + Node + PostgreSQL (Sequelize) + Tailwind**.
The original Laravel project is untouched; this repository is a separate build with a real backend.

## Features

- **Public**: home, registration, simulated/Razorpay payment, activation (set password), login, forgot password, scorecard verification.
- **Student panel**: dashboard, exams, instructions, registration acknowledgement, profile, payments & invoices, notifications, results & scorecards.
- **Exam hall**: server-timed exam, autosave, mark for review, palette, tab-switch warnings, offline retry, stop/resume overlays, submit summary.
- **Admin panel** (role based): dashboard, students, registrations, payments (refunds), question bank, categories, batches, exams, live control, monitoring, results, scorecards, notifications, email management, reports, settings.
- **Roles**: `super_admin`, `exam_controller`, `accounts`, `student`.

## Architecture

| Layer | Location |
| --- | --- |
| Pages / views (client) | `src/app/**/view.tsx` (each `page.tsx` is a server wrapper) |
| Reusable UI | `src/components` |
| API route handlers (thin) | `src/app/api/**/route.ts` |
| Business logic (service layer) | `src/services` |
| Validation (zod) | `src/validations` |
| Models / DB | `src/models`, `src/lib/db.ts` |
| Auth, permissions, errors, API wrapper | `src/lib`, `src/proxy.ts` (middleware) |
| Migrations & seeders | `database/migrations`, `database/seeders` |

Security: bcrypt password hashing, JWT in an httpOnly cookie, origin check on mutating requests, zod validation on every input, parameterised Sequelize queries, escaped rendering (no raw HTML), and all secrets read from the server environment only.

## Setup

1. Create an empty PostgreSQL database (for example `neet_portal`).
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `AUTH_SECRET`, `SCORECARD_SECRET` and `SEED_DEFAULT_PASSWORD`.
3. Install, migrate and seed:

```powershell
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000.

### Seeded accounts

All seeded accounts use the password you put in `SEED_DEFAULT_PASSWORD`.

| Role | Email |
| --- | --- |
| Super admin | ramya@macnusneet.in |
| Exam controller | karthi@macnusneet.in |
| Accounts | accounts@macnusneet.in |
| Students | e.g. aarav.k@gmail.com, diya.r@gmail.com |

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:migrate` / `db:migrate:undo` | Apply / revert migrations |
| `npm run db:seed` / `db:seed:undo` | Load / remove the prototype records |
| `npm run db:reset` | Undo all, migrate, seed (destroys data) |

## Configuration notes

- `PAYMENT_MODE=simulated` reproduces the prototype checkout. Use `razorpay` with the three `RAZORPAY_*` keys for real payments; the webhook URL is shown in Admin > Settings.
- Emails are sent only when `SMTP_PASSWORD` is set; otherwise they are logged as "skipped".
- The prototype only contains 12 sample questions. Add more in Admin > Question bank (or CSV import) before creating a full 180-question exam.
- Live exam updates use polling (every few seconds); no websocket server is required.
"# testfiy" 
"# testfiy_next" 
