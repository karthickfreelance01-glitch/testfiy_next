import "server-only";
import crypto from "crypto";
import { Op, type WhereOptions } from "sequelize";
import type { z } from "zod";
import { hashPassword } from "@/lib/auth";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { avatarColor, fmtDate } from "@/lib/format";
import { nextRegNo } from "@/lib/ids";
import { db, type Student, type User } from "@/models";
import type { adminStudentSchema } from "@/validations/admin";
import type { profileContactSchema, profilePersonalSchema } from "@/validations/student";
import { PHOTO_MAX_BYTES } from "@/validations/auth";
import { audit } from "./audit.service";
import { requestPasswordReset, sendActivation } from "./auth.service";
import { sendEmail, sendTemplate } from "./email.service";
import { notifyUsers } from "./notification.service";
import { deleteUpload, saveImage } from "./upload.service";

/** Students: admin management, registrations queue and the student's own profile. */

const studentInclude = () => {
  const { User: U, Batch, Plan } = db();
  return [
    { model: U, as: "user", required: true },
    { model: Batch, as: "batch", required: false },
    { model: Plan, as: "plan", required: false },
  ];
};

export function serializeStudent(s: Student) {
  const u = s.user;
  return {
    id: s.id,
    userId: s.userId,
    regNo: s.regNo,
    name: u?.name ?? "",
    email: u?.email ?? "",
    avatarColor: u?.avatarColor ?? null,
    status: u?.status ?? "pending",
    lastLoginAt: u?.lastLoginAt ?? null,
    activatedAt: u?.activatedAt ?? null,
    dob: s.dob,
    gender: s.gender,
    category: s.category,
    nationality: s.nationality,
    fatherName: s.fatherName,
    motherName: s.motherName,
    mobile: s.mobile,
    state: s.state,
    city: s.city,
    address: s.address,
    photoUrl: s.photoPath ? `/api/files/${s.photoPath}` : null,
    batch: s.batch ? { id: s.batch.id, code: s.batch.code, name: s.batch.name } : null,
    plan: s.plan
      ? { id: s.plan.id, code: s.plan.code, name: s.plan.name, examsIncluded: s.plan.examsIncluded, validUntil: s.plan.validUntil }
      : null,
    paymentStatus: s.paymentStatus,
    registrationStatus: s.registrationStatus,
    approvedAt: s.approvedAt,
    batchAssignedAt: s.batchAssignedAt,
    preferredSessionId: s.preferredSessionId,
    createdAt: s.createdAt,
  };
}
export type StudentDTO = ReturnType<typeof serializeStudent>;

// ------------------------------------------------------------------- lists
export interface StudentListQuery {
  page: number;
  pageSize: number;
  q: string;
  batchId?: number | "none";
  payment?: string;
  category?: string;
  status?: string;
  registration?: string;
  sort?: string;
  order: "asc" | "desc";
}

function studentWhere(query: Partial<StudentListQuery>): WhereOptions {
  const where: Record<string | symbol, unknown> = {};
  if (query.batchId === "none") where.batchId = null;
  else if (query.batchId) where.batchId = query.batchId;
  if (query.payment && query.payment !== "all") where.paymentStatus = query.payment;
  if (query.category && query.category !== "all") where.category = query.category;
  if (query.registration && query.registration !== "all") where.registrationStatus = query.registration;
  if (query.status && query.status !== "all") where["$user.status$"] = query.status;
  if (query.q) {
    const like = `%${query.q}%`;
    where[Op.or] = [
      { regNo: { [Op.iLike]: like } },
      { mobile: { [Op.iLike]: like } },
      { city: { [Op.iLike]: like } },
      { "$user.name$": { [Op.iLike]: like } },
      { "$user.email$": { [Op.iLike]: like } },
    ];
  }
  return where as WhereOptions;
}

const SORTS: Record<string, string[]> = {
  name: ["user", "name"],
  regNo: ["regNo"],
  date: ["createdAt"],
  city: ["city"],
};

export async function listStudents(query: StudentListQuery) {
  const { Student: S, User: U } = db();
  const sort = SORTS[query.sort ?? "date"] ?? SORTS.date;
  const { rows, count } = await S.findAndCountAll({
    where: studentWhere(query),
    include: studentInclude(),
    order: [[...sort, query.order.toUpperCase()] as unknown as [string, string]],
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
    subQuery: false,
    distinct: true,
  });
  const [total, active, awaiting, unassigned] = await Promise.all([
    S.count(),
    S.count({ include: [{ model: U, as: "user", where: { status: "active" } }] }),
    S.count({ where: { paymentStatus: { [Op.in]: ["pending", "failed"] } } }),
    S.count({ where: { batchId: null, paymentStatus: "paid" } }),
  ]);
  return { rows: rows.map(serializeStudent), total: count, stats: { total, active, awaiting, unassigned } };
}

export async function exportStudents(query: Partial<StudentListQuery>) {
  const rows = await db().Student.findAll({
    where: studentWhere(query),
    include: studentInclude(),
    order: [["createdAt", "DESC"]],
    subQuery: false,
  });
  return rows.map(serializeStudent);
}

export async function getStudentDetail(id: number) {
  const { Student: S, Result, ExamAttempt, ExamSession, Exam, Payment } = db();
  const s = await S.findByPk(id, { include: studentInclude() });
  if (!s) throw notFound("Student");
  const [results, attempts, payments] = await Promise.all([
    Result.findAll({ where: { studentId: id }, include: [{ model: Exam, as: "exam" }, { model: ExamSession, as: "session" }], order: [["createdAt", "DESC"]] }),
    ExamAttempt.findAll({
      where: { studentId: id },
      include: [{ model: ExamSession, as: "session", include: [{ model: Exam, as: "exam" }] }],
      order: [["startedAt", "DESC"]],
    }),
    Payment.findAll({ where: { studentId: id, status: { [Op.ne]: "created" } }, order: [["createdAt", "DESC"]] }),
  ]);
  const history = attempts.map((a) => {
    const r = results.find((x) => x.sessionId === a.sessionId);
    const published = r && a.session?.resultStatus === "published";
    return {
      exam: a.session?.exam?.title ?? "",
      status: a.status,
      score: published ? Number(r.totalScore) : null,
      maxScore: published ? Number(r.maxScore) : null,
      rank: published ? r.overallRank : null,
    };
  });
  for (const r of results) {
    if (!attempts.some((a) => a.sessionId === r.sessionId)) {
      history.push({ exam: r.exam?.title ?? "", status: "submitted", score: Number(r.totalScore), maxScore: Number(r.maxScore), rank: r.overallRank });
    }
  }
  return {
    ...serializeStudent(s),
    history,
    payments: payments.map((p) => ({ id: p.id, amount: Number(p.amount), status: p.status, invoiceNo: p.invoiceNo, date: p.paidAt ?? p.createdAt })),
  };
}

// ---------------------------------------------------------------- mutations
type AdminStudentInput = z.infer<typeof adminStudentSchema>;

async function assertEmailFree(email: string, exceptUserId?: number) {
  const existing = await db().User.findOne({ where: { email: email.trim().toLowerCase() } });
  if (existing && existing.id !== exceptUserId) {
    throw conflict("Another account already uses this email.");
  }
}

async function assertBatchHasRoom(batchId: number, adding: number, exceptStudentIds: number[] = []) {
  const { Batch, Student: S } = db();
  const batch = await Batch.findByPk(batchId);
  if (!batch) throw badRequest("The selected batch does not exist.");
  const filled = await S.count({ where: { batchId, id: { [Op.notIn]: exceptStudentIds.length ? exceptStudentIds : [0] } } });
  if (filled + adding > batch.capacity) {
    throw conflict(`${batch.name} has ${Math.max(0, batch.capacity - filled)} seat(s) left (capacity ${batch.capacity}).`);
  }
  return batch;
}

export async function createStudent(admin: User, input: AdminStudentInput, ip: string) {
  await assertEmailFree(input.email);
  if (input.batchId) await assertBatchHasRoom(input.batchId, 1);
  const { sequelize, User: U, Student: S } = db();
  const student = await sequelize.transaction(async (transaction) => {
    const user = await U.create(
      {
        name: input.name,
        email: input.email,
        // Unusable random password until the student sets one from the activation link.
        passwordHash: await hashPassword(crypto.randomBytes(24).toString("base64url")),
        role: "student",
        status: input.status,
        avatarColor: avatarColor(input.name),
        lastLoginAt: null,
        activatedAt: null,
      },
      { transaction }
    );
    const s = await S.create(
      {
        userId: user.id,
        regNo: await nextRegNo(transaction),
        dob: input.dob,
        gender: input.gender ?? null,
        category: input.category ?? null,
        fatherName: input.fatherName,
        motherName: input.motherName,
        mobile: input.mobile,
        state: input.state,
        city: input.city,
        address: input.address,
        photoPath: null,
        planId: input.planId ?? null,
        preferredSessionId: null,
        batchId: input.batchId ?? null,
        batchAssignedAt: input.batchId ? new Date() : null,
        // Added by the exam cell: counted as confirmed unless left pending.
        paymentStatus: input.status === "pending" ? "pending" : "paid",
        registrationStatus: "approved",
        approvedAt: new Date(),
      },
      { transaction }
    );
    await audit({ action: "student.created", message: `Added student ${input.name} (${s.regNo})`, actor: admin, entityType: "student", entityId: s.id, ip, transaction });
    return s;
  });
  const fresh = await S.findByPk(student.id, { include: studentInclude() });
  if (fresh?.user && input.status !== "blocked") void sendActivation(Object.assign(fresh.user, { student: fresh })).catch(() => {});
  return serializeStudent(fresh!);
}

export async function updateStudent(admin: User, id: number, input: AdminStudentInput, ip: string) {
  const { sequelize, Student: S } = db();
  const s = await S.findByPk(id, { include: studentInclude() });
  if (!s || !s.user) throw notFound("Student");
  await assertEmailFree(input.email, s.userId);
  if (input.batchId && input.batchId !== s.batchId) await assertBatchHasRoom(input.batchId, 1, [s.id]);
  const user = s.user;
  await sequelize.transaction(async (transaction) => {
    const revoke = input.status !== user.status && ["blocked", "inactive"].includes(input.status);
    await user.update(
      {
        name: input.name,
        email: input.email,
        status: input.status,
        tokenVersion: revoke ? user.tokenVersion + 1 : user.tokenVersion,
      },
      { transaction }
    );
    await s.update(
      {
        mobile: input.mobile,
        dob: input.dob,
        gender: input.gender ?? null,
        category: input.category ?? null,
        fatherName: input.fatherName,
        motherName: input.motherName,
        state: input.state,
        city: input.city,
        address: input.address,
        planId: input.planId ?? s.planId,
        batchId: input.batchId ?? null,
        batchAssignedAt: input.batchId && input.batchId !== s.batchId ? new Date() : s.batchAssignedAt,
      },
      { transaction }
    );
    await audit({ action: "student.updated", message: `Updated student ${input.name} (${s.regNo})`, actor: admin, entityType: "student", entityId: s.id, ip, transaction });
  });
  return serializeStudent((await S.findByPk(id, { include: studentInclude() }))!);
}

/** Soft delete: the account goes; payments and results stay for the audit trail. */
export async function deleteStudent(admin: User, id: number, ip: string) {
  const { sequelize, Student: S, User: U } = db();
  const s = await S.findByPk(id, { include: [{ model: U, as: "user" }] });
  if (!s) throw notFound("Student");
  await sequelize.transaction(async (transaction) => {
    if (s.user) {
      await s.user.update({ tokenVersion: s.user.tokenVersion + 1 }, { transaction });
      await s.user.destroy({ transaction });
    }
    await s.destroy({ transaction });
    await audit({ action: "student.deleted", message: `Deleted student ${s.user?.name ?? ""} (${s.regNo})`, actor: admin, entityType: "student", entityId: s.id, level: "danger", ip, transaction });
  });
}

export async function assignBatch(admin: User, input: { studentIds: number[]; batchId: number; notify: boolean }, ip: string) {
  const { sequelize, Student: S, User: U } = db();
  const students = await S.findAll({ where: { id: input.studentIds }, include: [{ model: U, as: "user" }] });
  if (!students.length) throw badRequest("Select at least one student.");
  const moving = students.filter((s) => s.batchId !== input.batchId);
  const batch = await assertBatchHasRoom(input.batchId, moving.length, students.map((s) => s.id));
  await sequelize.transaction(async (transaction) => {
    await S.update({ batchId: batch.id, batchAssignedAt: new Date() }, { where: { id: moving.map((s) => s.id) }, transaction });
    if (input.notify) {
      await notifyUsers(
        moving.map((s) => s.userId),
        {
          type: "batch.assigned",
          title: "Batch assigned",
          message: `You have been assigned to ${batch.name} for the Model Examination series.`,
          icon: "users",
          tone: "navy",
          link: "/student/exams",
        },
        transaction
      );
    }
    await audit({ action: "batch.assigned", message: `Assigned ${moving.length} student(s) to ${batch.name}`, actor: admin, entityType: "batch", entityId: batch.id, ip, transaction });
  });
  if (input.notify) {
    for (const s of moving) {
      if (s.user) {
        void sendEmail({
          to: s.user.email,
          subject: `You are assigned to ${batch.name}`,
          text: `Dear ${s.user.name},\n\nYou have been assigned to ${batch.name} (${batch.code}) for the NEET Model Examination series. Your examinations and schedule are on your dashboard.\n\nRegards,\nExamination Cell`,
          templateName: "Batch assigned",
        }).catch(() => {});
      }
    }
  }
  return { assigned: moving.length, batch: { id: batch.id, name: batch.name } };
}

export async function resendActivation(admin: User, id: number, ip: string) {
  const s = await db().Student.findByPk(id, { include: [{ model: db().User, as: "user" }] });
  if (!s?.user) throw notFound("Student");
  await sendActivation(Object.assign(s.user, { student: s }));
  await audit({ action: "student.activation_sent", message: `Activation email re-sent to ${s.user.email}`, actor: admin, entityType: "student", entityId: s.id, ip });
}

export async function sendResetLink(admin: User, id: number, ip: string) {
  const s = await db().Student.findByPk(id, { include: [{ model: db().User, as: "user" }] });
  if (!s?.user) throw notFound("Student");
  await requestPasswordReset(s.user.email, `admin:${admin.id}`);
  await audit({ action: "student.reset_sent", message: `Password reset link sent to ${s.user.email}`, actor: admin, entityType: "student", entityId: s.id, ip });
}

// ------------------------------------------------------------ registrations
export async function listRegistrations(filter: string, q = "") {
  const { Student: S } = db();
  const where = studentWhere({ payment: filter || undefined, q });
  const rows = await S.findAll({ where, include: studentInclude(), order: [["createdAt", "DESC"]], subQuery: false });
  const [all, pending, paid, failed] = await Promise.all([
    S.count(),
    S.count({ where: { paymentStatus: "pending" } }),
    S.count({ where: { paymentStatus: "paid" } }),
    S.count({ where: { paymentStatus: "failed" } }),
  ]);
  return { rows: rows.map(serializeStudent), counts: { all, pending, paid, failed } };
}

async function remind(s: Student) {
  if (!s.user) return;
  await notifyUsers([s.userId], {
    type: "payment.reminder",
    title: "Complete your payment",
    message: "Your registration is saved. Pay the examination fee to confirm your seat.",
    icon: "bell",
    tone: "gold",
    link: "/payment",
  });
  await sendTemplate("registration.success", s.user.email, { name: s.user.name, reg_no: s.regNo });
}

export async function registrationAction(admin: User, id: number, action: "approve" | "reject" | "remind", ip: string) {
  const { Student: S, User: U } = db();
  const s = await S.findByPk(id, { include: [{ model: U, as: "user" }] });
  if (!s || !s.user) throw notFound("Registration");
  if (action === "remind") {
    if (s.paymentStatus === "paid") throw conflict("This student has already paid.");
    await remind(s);
  } else if (action === "approve") {
    if (s.paymentStatus !== "paid") throw conflict("Only paid registrations can be approved.");
    await s.update({ registrationStatus: "approved", approvedAt: new Date() });
    await notifyUsers([s.userId], { type: "registration.approved", title: "Registration approved", message: `Your registration ${s.regNo} has been verified by the examination cell.`, icon: "user-check", tone: "green", link: "/student/registration" });
  } else {
    await s.update({ registrationStatus: "rejected" });
    await s.user.update({ status: "inactive", tokenVersion: s.user.tokenVersion + 1 });
    await notifyUsers([s.userId], { type: "registration.rejected", title: "Registration rejected", message: "Your registration could not be accepted. Contact the examination cell for details.", icon: "user-x", tone: "rose", link: null });
  }
  await audit({ action: `registration.${action}`, message: `Registration ${s.regNo} — ${action}`, actor: admin, entityType: "student", entityId: s.id, level: action === "reject" ? "danger" : "info", ip });
  return serializeStudent((await S.findByPk(id, { include: studentInclude() }))!);
}

export async function remindAllPending(admin: User, ip: string) {
  const { Student: S, User: U } = db();
  const rows = await S.findAll({
    where: { paymentStatus: { [Op.in]: ["pending", "failed"] } },
    include: [{ model: U, as: "user", where: { status: { [Op.notIn]: ["blocked", "inactive"] } } }],
  });
  for (const s of rows) await remind(s);
  await audit({ action: "registration.remind_all", message: `Payment reminders sent to ${rows.length} pending registration(s)`, actor: admin, ip });
  return { sent: rows.length };
}

// ---------------------------------------------------------- student's own
export async function getOwnProfile(user: User) {
  const s = await db().Student.findOne({ where: { userId: user.id }, include: [...studentInclude(), "preferredSession"] });
  if (!s) throw notFound("Student");
  const payment = await db().Payment.findOne({ where: { studentId: s.id, status: "captured" }, order: [["paidAt", "ASC"]] });
  const timeline = [
    { label: "Registered", at: s.createdAt, done: true },
    { label: "Payment verified", at: payment?.paidAt ?? null, done: !!payment },
    { label: "Account activated", at: user.activatedAt, done: !!user.activatedAt },
    { label: "Batch assigned", at: s.batchAssignedAt, done: !!s.batchId, note: s.batch ? s.batch.name : null },
  ];
  return { ...serializeStudent(s), timeline, registeredOn: fmtDate(s.createdAt) };
}

export async function updatePersonal(student: Student, input: z.infer<typeof profilePersonalSchema>) {
  await student.update(input);
  return student;
}

export async function updateContact(user: User, student: Student, input: z.infer<typeof profileContactSchema>) {
  await assertEmailFree(input.email, user.id);
  const { sequelize } = db();
  await sequelize.transaction(async (transaction) => {
    await user.update({ email: input.email }, { transaction });
    await student.update({ mobile: input.mobile, state: input.state, city: input.city, address: input.address }, { transaction });
  });
}

export async function updatePhoto(student: Student, file: File) {
  const path = await saveImage(file, "photos", PHOTO_MAX_BYTES);
  const old = student.photoPath;
  await student.update({ photoPath: path });
  await deleteUpload(old);
  return `/api/files/${path}`;
}
