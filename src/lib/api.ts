import "server-only";
import { NextResponse, connection, type NextRequest } from "next/server";
import {
  BaseError as SequelizeBaseError,
  ConnectionError,
  ForeignKeyConstraintError,
  UniqueConstraintError,
  ValidationError as SequelizeValidationError,
} from "sequelize";
import { ZodError, type ZodType } from "zod";
import { db, type Student, type User } from "@/models";
import { SESSION_COOKIE, verifySession } from "./auth";
import { AppError, forbidden, unauthorized, validationError } from "./errors";
import { can, type Permission } from "./permissions";

/**
 * Route-handler wrapper: one place for authentication, authorisation,
 * cross-site request blocking, consistent JSON responses and error mapping.
 *
 * Success:  { success: true, data, meta? }
 * Failure:  { success: false, error: { code, message, details? } }
 */

export type AuthMode = "public" | "optional" | "user" | "admin" | "student";

export interface ApiOptions {
  auth?: AuthMode;
  permission?: Permission;
  /** Let a student whose fee is still unpaid (status "pending") through. */
  allowPending?: boolean;
  /** For server-to-server callbacks (payment webhook) that carry no Origin. */
  skipOriginCheck?: boolean;
}

export interface ApiContext<P> {
  req: NextRequest;
  params: P;
  user: User | null;
  student: Student | null;
  ip: string;
}

export class Paginated<T> {
  constructor(
    public data: T[],
    public meta: { page: number; pageSize: number; total: number; totalPages: number; [k: string]: unknown }
  ) {}
}

export const paginated = <T>(data: T[], total: number, page: number, pageSize: number, extra: Record<string, unknown> = {}) =>
  new Paginated(data, { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)), ...extra });

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function isCrossSite(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin) {
    try {
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      return new URL(origin).host !== host;
    } catch {
      return true;
    }
  }
  return req.headers.get("sec-fetch-site") === "cross-site";
}

export function clientIp(req: NextRequest): string {
  return (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
}

/** Load the signed-in user from the session cookie, or null. */
export async function currentUser(req: NextRequest): Promise<User | null> {
  const session = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  const { User: UserModel, Student: StudentModel } = db();
  const user = await UserModel.findByPk(session.sub, {
    include: [{ model: StudentModel, as: "student", required: false }],
  });
  if (!user || user.tokenVersion !== session.tv) return null;
  if (user.status === "blocked" || user.status === "inactive") return null;
  return user;
}

export function api<P = Record<string, string>>(
  fn: (ctx: ApiContext<P>) => Promise<unknown>,
  options: ApiOptions = {}
) {
  const mode = options.auth ?? "user";
  return async (req: NextRequest, routeCtx?: { params?: Promise<P> }): Promise<Response> => {
    await connection(); // always run per request, never prerender
    try {
      if (MUTATING.has(req.method) && !options.skipOriginCheck && isCrossSite(req)) {
        throw forbidden("Cross-site request blocked.");
      }
      const params = (routeCtx?.params ? await routeCtx.params : {}) as P;

      let user: User | null = null;
      if (mode !== "public") {
        user = await currentUser(req);
        if (!user && mode !== "optional") throw unauthorized();
      }
      if (user && mode === "admin") {
        if (!user.isAdmin) throw forbidden();
        if (options.permission && !can(user.role, options.permission)) throw forbidden();
      }
      if (user && mode === "student") {
        if (user.role !== "student" || !user.student) throw forbidden("This area is for students.");
        if (user.status === "pending" && !options.allowPending) {
          throw new AppError(402, "PAYMENT_REQUIRED", "Complete your fee payment to use the student dashboard.");
        }
      }

      const result = await fn({ req, params, user, student: user?.student ?? null, ip: clientIp(req) });
      if (result instanceof Response) return result;
      if (result instanceof Paginated) {
        return NextResponse.json({ success: true, data: result.data, meta: result.meta });
      }
      return NextResponse.json({ success: true, data: result ?? null });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): Response {
  const body = (status: number, code: string, message: string, details?: unknown) =>
    NextResponse.json({ success: false, error: { code, message, ...(details ? { details } : {}) } }, { status });

  if (err instanceof AppError) return body(err.status, err.code, err.message, err.details);
  if (err instanceof ZodError) {
    return body(422, "VALIDATION_ERROR", "Please correct the highlighted fields.", fieldErrors(err));
  }
  if (err instanceof UniqueConstraintError) {
    const field = err.errors[0]?.path ?? "value";
    return body(409, "CONFLICT", `This ${humanize(field)} is already in use.`, { [field]: "Already in use" });
  }
  if (err instanceof ForeignKeyConstraintError) {
    return body(409, "IN_USE", "This record is linked to other records and cannot be changed this way.");
  }
  if (err instanceof SequelizeValidationError) {
    const details = Object.fromEntries(err.errors.map((e) => [e.path ?? "field", e.message]));
    return body(422, "VALIDATION_ERROR", "Please correct the highlighted fields.", details);
  }
  if (err instanceof ConnectionError || (err instanceof SequelizeBaseError && err.name.includes("Connection"))) {
    console.error("[api] database connection error:", err.message);
    return body(503, "DATABASE_UNAVAILABLE", "The database is not reachable. Check DATABASE_URL in .env.");
  }
  if (err instanceof Error && err.message.startsWith("Invalid environment configuration")) {
    console.error("[api]", err.message);
    return body(500, "CONFIGURATION_ERROR", "Server configuration is incomplete. See the server log.");
  }
  console.error("[api] unexpected error:", err);
  return body(500, "SERVER_ERROR", "Something went wrong. Please try again.");
}

function humanize(field: string) {
  return field.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
}

export function fieldErrors(err: ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

/** Parse and validate a JSON body. */
export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw validationError("The request body must be valid JSON.");
  }
  return schema.parse(raw);
}

/**
 * Parse a multipart form: JSON fields travel in a "data" part (validated with
 * the schema); files are read from the returned FormData.
 */
export async function parseForm<T>(req: NextRequest, schema: ZodType<T>): Promise<{ data: T; form: FormData }> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw validationError("The request must be multipart/form-data.");
  }
  let raw: unknown = {};
  const part = form.get("data");
  if (typeof part === "string") {
    try {
      raw = JSON.parse(part);
    } catch {
      throw validationError("Invalid form data.");
    }
  }
  return { data: schema.parse(raw), form };
}

/** A File from a multipart form, or null when absent/empty. */
export const formFile = (form: FormData, name: string): File | null => {
  const v = form.get(name);
  return v && typeof v !== "string" && v.size > 0 ? v : null;
};

/** Parse and validate query-string parameters. */
export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}

export const intParam = (value: string | undefined, what = "id"): number => {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw validationError(`Invalid ${what}.`);
  return n;
};
