import "server-only";
import { NextResponse } from "next/server";
import { Op } from "sequelize";
import {
  SESSION_COOKIE,
  createOneTimeToken,
  hashPassword,
  hashToken,
  sessionCookieOptions,
  signSession,
  verifyPassword,
} from "@/lib/auth";
import { AppError, badRequest, conflict, forbidden, unauthorized } from "@/lib/errors";
import { avatarColor } from "@/lib/format";
import { nextRegNo } from "@/lib/ids";
import { rateLimit } from "@/lib/rate-limit";
import { db, type User } from "@/models";
import type { z } from "zod";
import type { loginSchema, registerSchema } from "@/validations/auth";
import { PHOTO_MAX_BYTES } from "@/validations/auth";
import { audit } from "./audit.service";
import { appUrl, sendTemplate } from "./email.service";
import { notifyAdmins } from "./notification.service";
import { createOrder } from "./payment.service";
import { deleteUpload, saveImage } from "./upload.service";

/**
 * Authentication and account lifecycle:
 *   register -> (pending) -> pay -> active -> activation link to (re)set password
 *   login by email (admins, students) or registration number (students)
 *   forgot / reset password, change password, logout
 */

type TokenType = "activation" | "password_reset";
const ACTIVATION_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;

// Compared against when the account does not exist, so response time does not reveal it.
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword("not-a-real-password"));

export interface SessionUser {
  id: number;
  name: string;
  email: string;
  role: User["role"];
  status: User["status"];
  avatarColor: string | null;
  student: null | {
    id: number;
    regNo: string;
    photoPath: string | null;
    batchId: number | null;
    paymentStatus: string;
  };
}

export function toSessionUser(user: User): SessionUser {
  const s = user.student;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    avatarColor: user.avatarColor,
    student: s
      ? { id: s.id, regNo: s.regNo, photoPath: s.photoPath, batchId: s.batchId, paymentStatus: s.paymentStatus }
      : null,
  };
}

/** Where a user lands after signing in. */
export function homeFor(user: User): string {
  if (user.isAdmin) return "/admin/dashboard";
  if (user.status === "pending") return "/payment";
  return "/student/dashboard";
}

/** JSON success response that also sets the session cookie. */
export function withSession(data: unknown, user: User, remember = true): NextResponse {
  const { token, maxAge } = signSession({ sub: user.id, role: user.role, tv: user.tokenVersion }, remember);
  const res = NextResponse.json({ success: true, data });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
  return res;
}

export function clearSession(): NextResponse {
  const res = NextResponse.json({ success: true, data: null });
  res.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  return res;
}

// ------------------------------------------------------------------- login
export async function login(input: z.infer<typeof loginSchema>, ip: string) {
  const identifier = input.identifier.trim();
  rateLimit(`login:${ip}:${identifier.toLowerCase()}`, 5, 60_000);
  rateLimit(`login-ip:${ip}`, 30, 60_000);

  const { User: U, Student: S } = db();
  let user: User | null = null;
  if (identifier.includes("@")) {
    user = await U.findOne({
      where: { email: identifier.toLowerCase() },
      include: [{ model: S, as: "student", required: false }],
    });
  } else {
    const student = await S.findOne({ where: { regNo: identifier.toUpperCase() } });
    if (student) {
      user = await U.findByPk(student.userId, { include: [{ model: S, as: "student", required: false }] });
    }
  }

  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok) throw unauthorized("The email / registration number or password is incorrect.");

  if (input.role === "admin" && !user.isAdmin) {
    throw forbidden("This account is a student account. Use the Student tab to sign in.");
  }
  if (input.role === "student" && (user.role !== "student" || !user.student)) {
    throw forbidden("This is an administrator account. Use the Admin tab to sign in.");
  }
  if (user.status === "blocked") throw forbidden("This account is blocked. Contact the examination cell.");
  if (user.status === "inactive") throw forbidden("This account is inactive. Contact the examination cell.");
  if (user.isAdmin && user.status === "pending") {
    throw forbidden("Activate your account from the link in your email before signing in.");
  }

  await user.update({ lastLoginAt: new Date() });
  await audit({ action: "auth.login", message: `${user.name} signed in`, actor: user, entityType: "user", entityId: user.id, ip });
  return { user, redirect: homeFor(user) };
}

// ---------------------------------------------------------------- register
export async function register(input: z.infer<typeof registerSchema>, photo: File | null, ip: string) {
  rateLimit(`register:${ip}`, 10, 10 * 60_000);
  const { sequelize, User: U, Student: S, Plan, ExamSession } = db();

  const email = input.email.trim().toLowerCase();
  if (await U.findOne({ where: { email }, paranoid: true })) {
    throw conflict("An account with this email already exists. Log in or reset your password.");
  }
  const plan = await Plan.findOne({ where: { code: input.planCode, isActive: true } });
  if (!plan) throw badRequest("The selected fee plan is not available.");

  if (input.preferredSessionId) {
    const session = await ExamSession.findByPk(input.preferredSessionId);
    if (!session || !session.registrationOpen || !["scheduled", "draft"].includes(session.status)) {
      throw badRequest("Registration for the selected examination session is closed.", {
        preferredSessionId: "Choose another session",
      });
    }
  }

  const photoPath = photo && photo.size > 0 ? await saveImage(photo, "photos", PHOTO_MAX_BYTES) : null;
  try {
    const passwordHash = await hashPassword(input.password);
    const result = await sequelize.transaction(async (transaction) => {
      const user = await U.create(
        {
          name: input.name,
          email,
          passwordHash,
          role: "student",
          status: "pending",
          avatarColor: avatarColor(input.name),
          lastLoginAt: new Date(),
          activatedAt: null,
        },
        { transaction }
      );
      const student = await S.create(
        {
          userId: user.id,
          regNo: await nextRegNo(transaction),
          dob: input.dob,
          gender: input.gender,
          category: input.category,
          nationality: input.nationality || "Indian",
          fatherName: input.fatherName,
          motherName: input.motherName,
          mobile: input.mobile,
          state: input.state,
          city: input.city,
          address: input.address,
          photoPath,
          planId: plan.id,
          preferredSessionId: input.preferredSessionId ?? null,
          batchId: null,
          batchAssignedAt: null,
          approvedAt: null,
        },
        { transaction }
      );
      const order = await createOrder(student, plan, transaction);
      await notifyAdmins(
        {
          type: "registration.new",
          title: "New registration",
          message: `${user.name} (${student.regNo}) registered for the ${plan.name} plan`,
          icon: "user-plus",
          tone: "teal",
          link: "/admin/registrations",
        },
        transaction
      );
      await audit({
        action: "student.registered",
        message: `${user.name} registered (${student.regNo})`,
        actor: user,
        entityType: "student",
        entityId: student.id,
        ip,
        transaction,
      });
      return { user, student, order };
    });

    void sendTemplate("registration.success", email, { name: input.name, reg_no: result.student.regNo }).catch(() => {});
    const user = await U.findByPk(result.user.id, { include: [{ model: S, as: "student" }] });
    return { user: user!, regNo: result.student.regNo, orderId: result.order.orderId };
  } catch (err) {
    await deleteUpload(photoPath);
    throw err;
  }
}

// ---------------------------------------------------------- one-time tokens
export async function issueToken(userId: number, type: TokenType, ttlMs = type === "activation" ? ACTIVATION_TTL_MS : RESET_TTL_MS) {
  const { AccountToken } = db();
  // Any earlier unused token of the same type stops working.
  await AccountToken.update({ usedAt: new Date() }, { where: { userId, type, usedAt: null } });
  const { token, hash } = createOneTimeToken();
  await AccountToken.create({ userId, type, tokenHash: hash, expiresAt: new Date(Date.now() + ttlMs), usedAt: null });
  return token;
}

async function findValidToken(token: string) {
  const { AccountToken, User: U, Student: S } = db();
  const row = await AccountToken.findOne({
    where: { tokenHash: hashToken(token), usedAt: null, expiresAt: { [Op.gt]: new Date() } },
    include: [{ model: U, as: "user", required: true, include: [{ model: S, as: "student", required: false }] }],
  });
  if (!row || !row.user) {
    throw new AppError(410, "TOKEN_INVALID", "This link is invalid or has expired. Request a new one.");
  }
  return row;
}

/** What the set-password page shows before the user submits. */
export async function getTokenContext(token: string) {
  const row = await findValidToken(token);
  const u = row.user!;
  return {
    type: row.type,
    name: u.name,
    email: u.email,
    regNo: u.student?.regNo ?? null,
    expiresAt: row.expiresAt,
  };
}

/** Send the activation (set-password) email. */
export async function sendActivation(user: User) {
  const token = await issueToken(user.id, "activation");
  await sendTemplate("account.activate", user.email, {
    name: user.name,
    reg_no: user.student?.regNo ?? "",
    link: appUrl(`/set-password?token=${encodeURIComponent(token)}`),
  });
  return token;
}

/** Set a password from an activation or reset link. Signs the user in. */
export async function setPasswordWithToken(token: string, password: string, ip: string) {
  const row = await findValidToken(token);
  const { sequelize } = db();
  const user = row.user!;
  await sequelize.transaction(async (transaction) => {
    await row.update({ usedAt: new Date() }, { transaction });
    const updates: Partial<User> = {
      passwordHash: await hashPassword(password),
      tokenVersion: user.tokenVersion + 1,
    };
    if (row.type === "activation") {
      updates.activatedAt = new Date();
      const paid = user.student?.paymentStatus === "paid";
      if (user.status === "pending" && (user.isAdmin || paid)) updates.status = "active";
    }
    await user.update(updates, { transaction });
    await audit({
      action: row.type === "activation" ? "auth.activated" : "auth.password_reset",
      message: row.type === "activation" ? `${user.name} activated the account` : `${user.name} reset the password`,
      actor: user,
      entityType: "user",
      entityId: user.id,
      ip,
      transaction,
    });
  });
  if (user.status === "blocked" || user.status === "inactive") {
    return { user, redirect: "/login", signIn: false };
  }
  return { user, redirect: homeFor(user), signIn: true };
}

/** Always succeeds from the caller's view, whether or not the email exists. */
export async function requestPasswordReset(email: string, ip: string) {
  rateLimit(`reset:${ip}`, 5, 10 * 60_000);
  const { User: U } = db();
  const user = await U.findOne({ where: { email: email.trim().toLowerCase() } });
  if (user && user.status !== "blocked") {
    const token = await issueToken(user.id, "password_reset");
    await sendTemplate("password.reset", user.email, {
      name: user.name,
      link: appUrl(`/set-password?token=${encodeURIComponent(token)}&mode=reset`),
    });
    await audit({ action: "auth.reset_requested", message: `Password reset requested for ${user.email}`, entityType: "user", entityId: user.id, ip });
  }
}

export async function changePassword(user: User, currentPassword: string, password: string, ip: string) {
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new AppError(422, "VALIDATION_ERROR", "Your current password is incorrect.", {
      currentPassword: "Incorrect password",
    });
  }
  await user.update({ passwordHash: await hashPassword(password), tokenVersion: user.tokenVersion + 1 });
  await audit({ action: "auth.password_changed", message: `${user.name} changed the password`, actor: user, entityType: "user", entityId: user.id, ip });
  return user;
}

/** Sign out on every device by bumping the token version. */
export async function logoutEverywhere(user: User) {
  await user.update({ tokenVersion: user.tokenVersion + 1 });
}
