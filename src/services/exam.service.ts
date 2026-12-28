import "server-only";
import { Op, type Transaction } from "sequelize";
import type { z } from "zod";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { db, type Batch, type Exam, type ExamSession, type User } from "@/models";
import type { batchSchema, examSchema } from "@/validations/admin";
import { audit } from "./audit.service";
import { sendTemplate } from "./email.service";
import { notifyUsers } from "./notification.service";
import { fmtDate } from "@/lib/format";

/** Batches, examinations, exam sessions (exam x batch) and question-paper generation. */

const STARTED: ExamSession["status"][] = ["live", "stopped", "ended"];

// ----------------------------------------------------------------- helpers
export function examTotals(exam: Exam) {
  const questions = (exam.subjects ?? []).reduce((a, s) => a + s.questionCount, 0);
  return { totalQuestions: questions, totalMarks: questions * Number(exam.positiveMarks) };
}

/** Status label used across the admin UI. */
export function sessionLabel(s: Pick<ExamSession, "status" | "resultStatus">): string {
  if (s.resultStatus === "published") return "Result Published";
  if (s.status === "ended") return s.resultStatus === "approved" ? "Approved" : "Evaluated";
  const labels: Record<string, string> = { draft: "Draft", scheduled: "Scheduled", live: "Live", stopped: "Stopped", ended: "Ended" };
  return labels[s.status];
}

export function serializeSession(s: ExamSession) {
  return {
    id: s.id,
    examId: s.examId,
    batchId: s.batchId,
    batch: s.batch ? { id: s.batch.id, code: s.batch.code, name: s.batch.name, capacity: s.batch.capacity } : null,
    exam: s.exam ? { id: s.exam.id, code: s.exam.code, title: s.exam.title, durationMinutes: s.exam.durationMinutes } : null,
    scheduledDate: s.scheduledDate,
    startTime: s.startTime,
    endTime: s.endTime,
    registrationOpen: s.registrationOpen,
    status: s.status,
    resultStatus: s.resultStatus,
    label: sessionLabel(s),
    startedAt: s.startedAt,
    endsAt: s.endsAt,
    stoppedAt: s.stoppedAt,
    remainingSeconds: s.remainingSeconds,
    endedAt: s.endedAt,
    evaluatedAt: s.evaluatedAt,
    approvedAt: s.approvedAt,
    publishedAt: s.publishedAt,
  };
}

export function serializeExam(e: Exam) {
  const totals = examTotals(e);
  return {
    id: e.id,
    code: e.code,
    title: e.title,
    syllabus: e.syllabus,
    instructions: e.instructions,
    durationMinutes: e.durationMinutes,
    positiveMarks: Number(e.positiveMarks),
    negativeMarks: Number(e.negativeMarks),
    allowResume: e.allowResume,
    shuffleQuestions: e.shuffleQuestions,
    shuffleOptions: e.shuffleOptions,
    showExplanations: e.showExplanations,
    paperGeneratedAt: e.paperGeneratedAt,
    paperSize: e.questions?.length ?? null,
    ...totals,
    subjects: (e.subjects ?? []).map((s) => ({
      id: s.id,
      subjectId: s.subjectId,
      subject: s.subject ? { id: s.subject.id, code: s.subject.code, name: s.subject.name } : null,
      questionCount: s.questionCount,
      easyPct: s.easyPct,
      mediumPct: s.mediumPct,
      hardPct: s.hardPct,
      selectionMode: s.selectionMode,
    })),
    sessions: (e.sessions ?? []).map(serializeSession),
    createdAt: e.createdAt,
  };
}

const examInclude = () => {
  const { ExamSubject, Subject, ExamSession: ES, Batch: B } = db();
  return [
    { model: ExamSubject, as: "subjects", include: [{ model: Subject, as: "subject" }] },
    { model: ES, as: "sessions", include: [{ model: B, as: "batch" }] },
  ];
};

// ------------------------------------------------------------------ batches
export async function listBatches() {
  const { Batch: B, Student: S, ExamSession: ES, Exam: E, ExamSubject } = db();
  const batches = await B.findAll({
    include: [{ model: ES, as: "sessions", include: [{ model: E, as: "exam", include: [{ model: ExamSubject, as: "subjects" }] }] }],
    order: [["code", "ASC"]],
  });
  const counts = await Promise.all(batches.map((b) => S.count({ where: { batchId: b.id } })));
  return batches.map((b, i) => {
    const sessions = [...(b.sessions ?? [])].sort((x, y) => String(y.scheduledDate ?? "").localeCompare(String(x.scheduledDate ?? "")));
    const current = sessions.find((s) => ["live", "stopped"].includes(s.status)) ?? sessions.find((s) => s.status === "scheduled") ?? sessions[0];
    const totals = current?.exam ? examTotals(current.exam) : { totalQuestions: 0, totalMarks: 0 };
    return {
      id: b.id,
      code: b.code,
      name: b.name,
      capacity: b.capacity,
      startDate: b.startDate,
      endDate: b.endDate,
      status: b.status,
      liveNow: sessions.some((s) => s.status === "live"),
      students: counts[i],
      exam: current?.exam ? { id: current.exam.id, title: current.exam.title, code: current.exam.code, durationMinutes: current.exam.durationMinutes } : null,
      sessionId: current?.id ?? null,
      scheduledDate: current?.scheduledDate ?? null,
      questions: totals.totalQuestions,
      marks: totals.totalMarks,
      exams: sessions.map((s) => ({ sessionId: s.id, examId: s.examId, title: s.exam?.title ?? "", label: sessionLabel(s) })),
    };
  });
}

export async function getBatch(id: number) {
  const { Batch: B, Student: S, User: U } = db();
  const b = await B.findByPk(id);
  if (!b) throw notFound("Batch");
  const students = await S.findAll({ where: { batchId: id }, include: [{ model: U, as: "user" }], order: [["regNo", "ASC"]] });
  return { ...b.toJSON(), studentIds: students.map((s) => s.id), students: students.map((s) => ({ id: s.id, regNo: s.regNo, name: s.user?.name ?? "" })) };
}

export async function saveBatch(admin: User, input: z.infer<typeof batchSchema>, id: number | null, ip: string) {
  const { sequelize, Batch: B, Exam: E, ExamSession: ES, Student: S } = db();
  const batch = await sequelize.transaction(async (transaction) => {
    let b: Batch | null;
    const values = { name: input.name, code: input.code, capacity: input.capacity, startDate: input.startDate, endDate: input.endDate, status: input.status };
    if (id) {
      b = await B.findByPk(id, { transaction });
      if (!b) throw notFound("Batch");
      const filled = await S.count({ where: { batchId: id }, transaction });
      if (input.capacity < filled) throw badRequest(`Capacity cannot be below the ${filled} students already assigned.`, { capacity: `At least ${filled}` });
      await b.update(values, { transaction });
    } else {
      b = await B.create(values, { transaction });
    }
    if (input.examId) {
      const exam = await E.findByPk(input.examId, { transaction });
      if (!exam) throw badRequest("The selected examination does not exist.");
      await ES.findOrCreate({
        where: { examId: exam.id, batchId: b.id },
        defaults: {
          examId: exam.id,
          batchId: b.id,
          scheduledDate: input.startDate,
          startTime: null,
          endTime: null,
          status: input.status === "scheduled" ? "scheduled" : "draft",
          startedAt: null, endsAt: null, stoppedAt: null, remainingSeconds: null, endedAt: null,
          evaluatedAt: null, approvedAt: null, approvedBy: null, publishedAt: null, publishedBy: null,
        },
        transaction,
      });
    }
    if (input.studentIds.length) {
      const outside = await S.count({ where: { id: input.studentIds, batchId: { [Op.or]: [{ [Op.ne]: b.id }, { [Op.is]: null }] } }, transaction });
      const filled = await S.count({ where: { batchId: b.id }, transaction });
      if (filled + outside > b.capacity) throw conflict(`${b.name} has room for ${b.capacity - filled} more student(s).`);
      await S.update({ batchId: b.id, batchAssignedAt: new Date() }, { where: { id: input.studentIds, batchId: { [Op.or]: [{ [Op.ne]: b.id }, { [Op.is]: null }] } }, transaction });
    }
    await audit({ action: id ? "batch.updated" : "batch.created", message: `${id ? "Updated" : "Created"} batch ${b.code}`, actor: admin, entityType: "batch", entityId: b.id, ip, transaction });
    return b;
  });
  return batch;
}

export async function deleteBatch(admin: User, id: number, ip: string) {
  const { Batch: B, Student: S, ExamSession: ES } = db();
  const b = await B.findByPk(id);
  if (!b) throw notFound("Batch");
  if (await S.count({ where: { batchId: id } })) throw conflict("Move the students out of this batch before deleting it.");
  if (await ES.count({ where: { batchId: id } })) throw conflict("This batch has examination sessions. Remove it from those examinations first.");
  await b.destroy();
  await audit({ action: "batch.deleted", message: `Deleted batch ${b.code}`, actor: admin, entityType: "batch", entityId: id, level: "warning", ip });
}

// -------------------------------------------------------------------- exams
export async function listExams() {
  const exams = await db().Exam.findAll({ include: examInclude(), order: [["code", "ASC"]] });
  return exams.map(serializeExam);
}

export async function getExam(id: number) {
  const { ExamQuestion } = db();
  const e = await db().Exam.findByPk(id, { include: examInclude() });
  if (!e) throw notFound("Examination");
  const paper = await ExamQuestion.findAll({ where: { examId: id }, attributes: ["questionId", "subjectId"], order: [["sortOrder", "ASC"]] });
  const { SessionStudent, Student: S, User: U } = db();
  const links = await SessionStudent.findAll({ where: { sessionId: (e.sessions ?? []).map((s) => s.id) } });
  const students = links.length
    ? await S.findAll({ where: { id: links.map((l) => l.studentId) }, include: [{ model: U, as: "user" }] })
    : [];
  return {
    ...serializeExam(e),
    paperSize: paper.length,
    manualQuestionIds: paper.map((p) => p.questionId),
    paper: paper.map((p) => ({ questionId: p.questionId, subjectId: p.subjectId })),
    assignedStudents: students.map((s) => ({ id: s.id, regNo: s.regNo, name: s.user?.name ?? "" })),
  };
}

async function nextExamCode(transaction?: Transaction) {
  const rows = await db().Exam.findAll({ attributes: ["code"], transaction });
  const max = rows.reduce((m, r) => {
    const n = /^NMX-(\d+)$/.exec(r.code);
    return n ? Math.max(m, Number(n[1])) : m;
  }, 0);
  return `NMX-${String(max + 1).padStart(2, "0")}`;
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type ExamInput = z.infer<typeof examSchema>;

/**
 * Build the question paper: per subject, pick by difficulty mix from active
 * questions (topping up from other difficulty levels when one runs short),
 * or take the manually chosen questions.
 */
export async function generatePaper(examId: number, subjects: ExamInput["subjects"], transaction?: Transaction, topUp = true) {
  const { Question: Q, ExamQuestion, Subject, Exam: E } = db();
  const chosen: { questionId: number; subjectId: number }[] = [];
  const shortages: string[] = [];

  for (const cfg of subjects.filter((s) => s.include)) {
    const subject = await Subject.findByPk(cfg.subjectId, { transaction });
    const name = subject?.name ?? `Subject ${cfg.subjectId}`;
    if (cfg.selectionMode === "manual") {
      const ids = [...new Set(cfg.manualQuestionIds)];
      const valid = await Q.findAll({ where: { id: ids, subjectId: cfg.subjectId, status: "active" }, attributes: ["id"], transaction });
      if (valid.length > cfg.questionCount) {
        shortages.push(`${name}: pick at most ${cfg.questionCount} questions (${valid.length} selected)`);
        continue;
      }
      // Keep the hand-picked order and fill what is missing with random active questions.
      const picks = ids.filter((id) => valid.some((q) => q.id === id));
      if (topUp && picks.length < cfg.questionCount) {
        const rest = await Q.findAll({ where: { subjectId: cfg.subjectId, status: "active" }, attributes: ["id"], transaction });
        const more = shuffle(rest.map((q) => q.id).filter((id) => !picks.includes(id))).slice(0, cfg.questionCount - picks.length);
        picks.push(...more);
        if (picks.length < cfg.questionCount) {
          shortages.push(`${name}: needs ${cfg.questionCount}, the bank has ${picks.length} active`);
          continue;
        }
      }
      chosen.push(...picks.map((questionId) => ({ questionId, subjectId: cfg.subjectId })));
      continue;
    }
    const pool = await Q.findAll({ where: { subjectId: cfg.subjectId, status: "active" }, attributes: ["id", "difficulty"], transaction });
    if (pool.length < cfg.questionCount) {
      shortages.push(`${name}: needs ${cfg.questionCount}, the bank has ${pool.length} active`);
      continue;
    }
    const easy = Math.round((cfg.questionCount * cfg.easyPct) / 100);
    const hard = Math.round((cfg.questionCount * cfg.hardPct) / 100);
    const want = { easy, hard, medium: cfg.questionCount - easy - hard };
    const picked = new Set<number>();
    for (const level of ["easy", "medium", "hard"] as const) {
      shuffle(pool.filter((q) => q.difficulty === level)).slice(0, want[level]).forEach((q) => picked.add(q.id));
    }
    for (const q of shuffle(pool)) {
      if (picked.size >= cfg.questionCount) break;
      picked.add(q.id);
    }
    chosen.push(...[...picked].map((questionId) => ({ questionId, subjectId: cfg.subjectId })));
  }

  if (shortages.length) {
    throw badRequest(`Not enough questions to build the paper. ${shortages.join("; ")}. Add questions or reduce the counts.`, { subjects: shortages });
  }
  await ExamQuestion.destroy({ where: { examId }, transaction });
  await ExamQuestion.bulkCreate(chosen.map((c, i) => ({ examId, questionId: c.questionId, subjectId: c.subjectId, sortOrder: i + 1 })), { transaction });
  await E.update({ paperGeneratedAt: new Date() }, { where: { id: examId }, transaction });
  return chosen.length;
}

/** Rebuild the paper from the stored subject configuration (used before START). */
export async function ensurePaper(exam: Exam, transaction?: Transaction) {
  const { ExamQuestion, ExamSubject } = db();
  const subjects = await ExamSubject.findAll({ where: { examId: exam.id }, transaction });
  const expected = subjects.reduce((a, s) => a + s.questionCount, 0);
  const have = await ExamQuestion.count({ where: { examId: exam.id }, transaction });
  if (have === expected && have > 0) return have;
  const current = await ExamQuestion.findAll({ where: { examId: exam.id }, attributes: ["questionId", "subjectId"], order: [["sortOrder", "ASC"]], transaction });
  return generatePaper(
    exam.id,
    subjects.map((s) => ({
      subjectId: s.subjectId,
      include: true,
      questionCount: s.questionCount,
      easyPct: s.easyPct,
      mediumPct: s.mediumPct,
      hardPct: s.hardPct,
      // Hand-picked questions stay; the rest of each subject is filled at random.
      selectionMode: s.selectionMode === "manual" ? ("manual" as const) : ("random" as const),
      manualQuestionIds: s.selectionMode === "manual" ? current.filter((c) => c.subjectId === s.subjectId).map((c) => c.questionId).slice(0, s.questionCount) : [],
    })),
    transaction
  );
}

export async function saveExam(admin: User, input: ExamInput, id: number | null, ip: string) {
  const { sequelize, Exam: E, ExamSubject, ExamSession: ES, Batch: B } = db();
  const included = input.subjects.filter((s) => s.include);
  if (!included.length) throw badRequest("Include at least one subject.");
  const batchIds = input.sessions.map((s) => s.batchId);
  if (new Set(batchIds).size !== batchIds.length) throw badRequest("Each batch can be assigned only once.");
  if ((await B.count({ where: { id: batchIds } })) !== batchIds.length) throw badRequest("Select valid batches.");

  const newlyScheduled: number[] = [];
  const examId = await sequelize.transaction(async (transaction) => {
    let exam: Exam | null;
    const values = {
      title: input.title,
      syllabus: input.syllabus,
      instructions: input.instructions,
      durationMinutes: input.durationMinutes,
      positiveMarks: input.positiveMarks,
      negativeMarks: input.negativeMarks,
      allowResume: input.allowResume,
      shuffleQuestions: input.shuffleQuestions,
      shuffleOptions: input.shuffleOptions,
      showExplanations: input.showExplanations,
    };
    let started = false;
    if (id) {
      exam = await E.findByPk(id, { include: [{ model: ES, as: "sessions" }], transaction });
      if (!exam) throw notFound("Examination");
      started = (exam.sessions ?? []).some((s) => STARTED.includes(s.status));
      if (input.code && input.code !== exam.code) {
        if (started) throw conflict("The code of an examination that has started cannot change.");
        await exam.update({ code: input.code }, { transaction });
      }
      await exam.update(values, { transaction });
    } else {
      exam = await E.create({ ...values, code: input.code || (await nextExamCode(transaction)), paperGeneratedAt: null, createdBy: admin.id }, { transaction });
    }

    // Subject configuration and paper: frozen once any session has started.
    if (!started) {
      await ExamSubject.destroy({ where: { examId: exam.id }, transaction });
      await ExamSubject.bulkCreate(
        included.map((s) => ({
          examId: exam!.id,
          subjectId: s.subjectId,
          questionCount: s.questionCount,
          easyPct: s.easyPct,
          mediumPct: s.mediumPct,
          hardPct: s.hardPct,
          selectionMode: s.selectionMode,
        })),
        { transaction }
      );
      const hasManual = included.some((s) => s.selectionMode === "manual");
      if (input.schedule || hasManual) await generatePaper(exam.id, included, transaction, input.schedule);
    }

    // Sessions: add/update; remove ones not started that were dropped.
    const existing = await ES.findAll({ where: { examId: exam.id }, transaction });
    for (const s of existing) {
      if (!batchIds.includes(s.batchId)) {
        if (STARTED.includes(s.status)) throw conflict("A batch that has already sat this examination cannot be removed.");
        await s.destroy({ transaction });
      }
    }
    for (const s of input.sessions) {
      const row = existing.find((x) => x.batchId === s.batchId);
      const status = row && STARTED.includes(row.status) ? row.status : input.schedule ? "scheduled" : row?.status === "scheduled" ? "scheduled" : "draft";
      if (status === "scheduled" && row?.status !== "scheduled") newlyScheduled.push(s.batchId);
      const fields = { scheduledDate: s.scheduledDate, startTime: s.startTime, endTime: s.endTime, registrationOpen: s.registrationOpen };
      if (row) {
        await row.update(STARTED.includes(row.status) ? {} : { ...fields, status }, { transaction });
      } else {
        await ES.create(
          {
            examId: exam.id, batchId: s.batchId, ...fields, status,
            startedAt: null, endsAt: null, stoppedAt: null, remainingSeconds: null, endedAt: null,
            evaluatedAt: null, approvedAt: null, approvedBy: null, publishedAt: null, publishedBy: null,
          },
          { transaction }
        );
      }
    }
    if (input.studentIds !== undefined) await assignStudents(exam.id, input.studentIds, transaction);
    if (input.schedule && newlyScheduled.length && !input.sessions.every((s) => s.scheduledDate)) {
      throw badRequest("Set a date for every batch before scheduling.", { sessions: "Date required" });
    }
    await audit({
      action: id ? "exam.updated" : "exam.created",
      message: `${id ? "Updated" : "Created"} examination ${exam.code}${input.schedule ? " and scheduled it" : ""}`,
      actor: admin,
      entityType: "exam",
      entityId: exam.id,
      ip,
      transaction,
    });
    return exam.id;
  });

  if (newlyScheduled.length) await announceSchedule(examId, newlyScheduled);
  return getExam(examId);
}

/** Tell each newly scheduled batch's students (dashboard + email). */
async function announceSchedule(examId: number, batchIds: number[]) {
  const { Exam: E, ExamSession: ES, Student: S, User: U } = db();
  const exam = await E.findByPk(examId);
  if (!exam) return;
  for (const batchId of batchIds) {
    const session = await ES.findOne({ where: { examId, batchId } });
    const extra = session ? (await db().SessionStudent.findAll({ where: { sessionId: session.id } })).map((x) => x.studentId) : [];
    const students = await S.findAll({
      where: { [Op.or]: [{ batchId }, { id: extra }], paymentStatus: "paid" },
      include: [{ model: U, as: "user", where: { status: "active" } }],
    });
    const when = session?.scheduledDate ? fmtDate(session.scheduledDate) : "the announced date";
    await notifyUsers(students.map((s) => s.userId), {
      type: "exam.scheduled",
      title: "Examination scheduled",
      message: `${exam.title} is scheduled for ${when}${session?.startTime ? ` at ${session.startTime.slice(0, 5)}` : ""}.`,
      icon: "calendar-clock",
      tone: "teal",
      link: "/student/exams",
    });
    for (const s of students) {
      void sendTemplate("exam.scheduled", s.user!.email, { name: s.user!.name, exam_title: exam.title, date: when }).catch(() => {});
    }
  }
}

/**
 * Students outside the chosen batches join the first batch's session that has
 * not started. Those already in an assigned batch need no separate entry.
 */
async function assignStudents(examId: number, studentIds: number[], transaction: Transaction) {
  const { ExamSession: ES, SessionStudent, Student: S } = db();
  const sessions = await ES.findAll({ where: { examId }, order: [["id", "ASC"]], transaction });
  const open = sessions.filter((s) => !STARTED.includes(s.status));
  if (!open.length) return;
  await SessionStudent.destroy({ where: { sessionId: open.map((s) => s.id) }, transaction });
  if (!studentIds.length) return;
  const students = await S.findAll({ where: { id: studentIds }, attributes: ["id", "batchId", "paymentStatus"], transaction });
  if (students.some((s) => s.paymentStatus !== "paid")) throw badRequest("Only students who have paid can be added.", { studentIds: "Unpaid student" });
  const batches = new Set(sessions.map((s) => s.batchId));
  const extra = students.filter((s) => !s.batchId || !batches.has(s.batchId));
  await SessionStudent.bulkCreate(extra.map((s) => ({ sessionId: open[0].id, studentId: s.id })), { transaction });
}

/** Everything the question picker needs: per-subject targets, the set and the choices. */
export async function getPaper(examId: number) {
  const { Question: Q, Topic, ExamQuestion, Subject } = db();
  const e = await db().Exam.findByPk(examId, { include: examInclude() });
  if (!e) throw notFound("Examination");
  const locked = (e.sessions ?? []).some((s) => STARTED.includes(s.status));
  const selected = (await ExamQuestion.findAll({ where: { examId }, attributes: ["questionId"], order: [["sortOrder", "ASC"]] })).map((x) => x.questionId);
  const subjectIds = (e.subjects ?? []).map((s) => s.subjectId);
  const questions = await Q.findAll({
    where: { subjectId: subjectIds, [Op.or]: [{ status: "active" }, { id: selected }] },
    include: [{ model: Subject, as: "subject" }, { model: Topic, as: "topic" }],
    order: [["code", "ASC"]],
  });
  return {
    exam: { id: e.id, code: e.code, title: e.title, positiveMarks: Number(e.positiveMarks), negativeMarks: Number(e.negativeMarks) },
    locked,
    subjects: (e.subjects ?? [])
      .map((s) => ({ subjectId: s.subjectId, name: s.subject?.name ?? "", need: s.questionCount, order: s.subject?.sortOrder ?? 0 }))
      .sort((a, b) => a.order - b.order),
    selected,
    questions: questions.map((q) => ({
      id: q.id,
      code: q.code,
      subjectId: q.subjectId,
      topic: q.topic?.name ?? "",
      difficulty: q.difficulty,
      text: q.questionText,
      imageUrl: q.imagePath ? `/api/files/${q.imagePath}` : null,
    })),
  };
}

/** Save a hand-picked question set. A partial set is allowed; the rest is filled when the exam starts. */
export async function savePaper(admin: User, examId: number, questionIds: number[], ip: string) {
  const { sequelize, Exam: E, ExamSubject, ExamQuestion, ExamSession: ES, Question: Q, Subject } = db();
  const exam = await E.findByPk(examId, { include: [{ model: ES, as: "sessions" }] });
  if (!exam) throw notFound("Examination");
  if ((exam.sessions ?? []).some((s) => STARTED.includes(s.status))) {
    throw conflict("This examination has already started, so its questions are fixed.");
  }
  const ids = [...new Set(questionIds)];
  const found = await Q.findAll({ where: { id: ids, status: "active" }, attributes: ["id", "subjectId"] });
  const subjects = await ExamSubject.findAll({ where: { examId }, include: [{ model: Subject, as: "subject" }] });
  subjects.sort((a, b) => (a.subject?.sortOrder ?? 0) - (b.subject?.sortOrder ?? 0));

  const rows: { examId: number; questionId: number; subjectId: number; sortOrder: number }[] = [];
  const picked = new Map<number, number>();
  for (const s of subjects) {
    const mine = ids.filter((id) => found.some((q) => q.id === id && q.subjectId === s.subjectId));
    if (mine.length > s.questionCount) throw badRequest(`${s.subject?.name}: pick at most ${s.questionCount} questions.`);
    picked.set(s.id, mine.length);
    for (const questionId of mine) rows.push({ examId, questionId, subjectId: s.subjectId, sortOrder: rows.length + 1 });
  }
  const total = subjects.reduce((a, s) => a + s.questionCount, 0);

  await sequelize.transaction(async (transaction) => {
    for (const s of subjects) await s.update({ selectionMode: picked.get(s.id) ? "manual" : "random" }, { transaction });
    await ExamQuestion.destroy({ where: { examId }, transaction });
    await ExamQuestion.bulkCreate(rows, { transaction });
    await exam.update({ paperGeneratedAt: rows.length === total ? new Date() : null }, { transaction });
    await audit({ action: "exam.paper_saved", message: `Saved ${rows.length} of ${total} questions for ${exam.code}`, actor: admin, entityType: "exam", entityId: examId, ip, transaction });
  });
  return { saved: rows.length, total };
}

export async function duplicateExam(admin: User, id: number, ip: string) {
  const { sequelize, Exam: E, ExamSubject } = db();
  const src = await E.findByPk(id, { include: [{ model: ExamSubject, as: "subjects" }] });
  if (!src) throw notFound("Examination");
  const copy = await sequelize.transaction(async (transaction) => {
    const e = await E.create(
      {
        code: await nextExamCode(transaction),
        title: `${src.title} (copy)`,
        syllabus: src.syllabus,
        instructions: src.instructions,
        durationMinutes: src.durationMinutes,
        positiveMarks: src.positiveMarks,
        negativeMarks: src.negativeMarks,
        allowResume: src.allowResume,
        shuffleQuestions: src.shuffleQuestions,
        shuffleOptions: src.shuffleOptions,
        showExplanations: src.showExplanations,
        paperGeneratedAt: null,
        createdBy: admin.id,
      },
      { transaction }
    );
    await ExamSubject.bulkCreate(
      (src.subjects ?? []).map((s) => ({
        examId: e.id,
        subjectId: s.subjectId,
        questionCount: s.questionCount,
        easyPct: s.easyPct,
        mediumPct: s.mediumPct,
        hardPct: s.hardPct,
        selectionMode: "random" as const,
      })),
      { transaction }
    );
    await audit({ action: "exam.duplicated", message: `Duplicated ${src.code} as ${e.code} (draft)`, actor: admin, entityType: "exam", entityId: e.id, ip, transaction });
    return e;
  });
  return getExam(copy.id);
}

export async function deleteExam(admin: User, id: number, ip: string) {
  const { sequelize, Exam: E, ExamSession: ES, ExamSubject, ExamQuestion, ExamAttempt } = db();
  const exam = await E.findByPk(id, { include: [{ model: ES, as: "sessions" }] });
  if (!exam) throw notFound("Examination");
  const sessionIds = (exam.sessions ?? []).map((s) => s.id);
  if ((exam.sessions ?? []).some((s) => STARTED.includes(s.status)) || (sessionIds.length && (await ExamAttempt.count({ where: { sessionId: sessionIds } })))) {
    throw conflict("An examination that has been held cannot be deleted.");
  }
  await sequelize.transaction(async (transaction) => {
    await ExamQuestion.destroy({ where: { examId: id }, transaction });
    await ExamSubject.destroy({ where: { examId: id }, transaction });
    await ES.destroy({ where: { examId: id }, transaction });
    await exam.destroy({ transaction });
    await audit({ action: "exam.deleted", message: `Deleted examination ${exam.code}`, actor: admin, entityType: "exam", entityId: id, level: "warning", ip, transaction });
  });
}

/** Options for selects (exam/batch pickers, registration session list). */
export async function listSessions(filter: { status?: ExamSession["status"][]; registrationOpen?: boolean } = {}) {
  const { ExamSession: ES, Exam: E, Batch: B } = db();
  const where: Record<string, unknown> = {};
  if (filter.status) where.status = filter.status;
  if (filter.registrationOpen !== undefined) where.registrationOpen = filter.registrationOpen;
  const rows = await ES.findAll({
    where,
    include: [{ model: E, as: "exam" }, { model: B, as: "batch" }],
    order: [["scheduledDate", "ASC"], ["id", "ASC"]],
  });
  return rows.map(serializeSession);
}
