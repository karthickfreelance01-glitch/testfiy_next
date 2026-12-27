import "server-only";
import { Op } from "sequelize";
import { conflict, forbidden, notFound } from "@/lib/errors";
import { rollNumber, submissionCode } from "@/lib/ids";
import { db, type ExamAttempt, type ExamSession, type Student, type User } from "@/models";
import { audit } from "./audit.service";
import { examTotals, sessionLabel } from "./exam.service";
import { remainingSeconds, syncSession } from "./exam-session.service";
import { getSetting } from "./settings.service";

/**
 * The student's examination hall. Questions are sent without the answer key;
 * each attempt has its own question and option order, stored server-side, and
 * every answer is saved on the server the moment it is chosen.
 */

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function loadSession(sessionId: number) {
  const { ExamSession: ES, Exam, Batch } = db();
  const s = await ES.findByPk(sessionId, { include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }] });
  if (!s || !s.exam || !s.batch) throw notFound("Examination");
  return syncSession(s);
}

async function assertEligible(student: Student, user: User, session: ExamSession) {
  if (student.batchId !== session.batchId && !(await db().SessionStudent.count({ where: { sessionId: session.id, studentId: student.id } }))) {
    throw forbidden("This examination is not assigned to you or your batch.");
  }
  if (student.paymentStatus !== "paid") throw forbidden("Complete your fee payment to take the examination.");
  if (user.status !== "active") throw forbidden("Your account is not active.");
}

async function findAttempt(student: Student, sessionId: number) {
  return db().ExamAttempt.findOne({ where: { sessionId, studentId: student.id } });
}

// ------------------------------------------------------------- exam list
export async function listStudentExams(student: Student) {
  const { ExamSession: ES, Exam, Batch, ExamSubject, ExamAttempt, Result } = db();
  const [attempts, results] = await Promise.all([
    ExamAttempt.findAll({ where: { studentId: student.id } }),
    Result.findAll({ where: { studentId: student.id } }),
  ]);
  const ids = [...new Set([...attempts.map((a) => a.sessionId), ...results.map((r) => r.sessionId)])];
  const or: Record<string, unknown>[] = [];
  if (student.batchId) or.push({ batchId: student.batchId, status: { [Op.ne]: "draft" } });
  const assigned = (await db().SessionStudent.findAll({ where: { studentId: student.id } })).map((x) => x.sessionId);
  if (assigned.length) or.push({ id: assigned, status: { [Op.ne]: "draft" } });
  if (ids.length) or.push({ id: ids });
  if (!or.length) return [];
  const sessions = await ES.findAll({
    where: { [Op.or]: or },
    include: [{ model: Exam, as: "exam", include: [{ model: ExamSubject, as: "subjects" }] }, { model: Batch, as: "batch" }],
    order: [["scheduledDate", "ASC"]],
  });
  const out = [];
  for (const raw of sessions) {
    const s = await syncSession(raw);
    if (!s.exam) s.exam = raw.exam;
    if (!s.batch) s.batch = raw.batch;
    const a = attempts.find((x) => x.sessionId === s.id);
    const r = results.find((x) => x.sessionId === s.id);
    const published = s.resultStatus === "published";
    let action: "start" | "resume" | "locked" | "submitted" | "result" | "closed" = "locked";
    if (published && r) action = "result";
    else if (a && a.status !== "in_progress") action = "submitted";
    else if (s.status === "live") action = a ? "resume" : "start";
    else if (s.status === "ended") action = a ? "submitted" : "closed";
    const totals = examTotals(raw.exam!);
    out.push({
      sessionId: s.id,
      exam: { id: raw.exam!.id, code: raw.exam!.code, title: raw.exam!.title, durationMinutes: raw.exam!.durationMinutes, ...totals },
      batch: { code: raw.batch!.code, name: raw.batch!.name },
      scheduledDate: s.scheduledDate,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
      resultStatus: s.resultStatus,
      label: sessionLabel(s),
      attempt: a ? { status: a.status, startedAt: a.startedAt, submittedAt: a.submittedAt, submissionCode: a.submissionCode } : null,
      result: published && r ? { totalScore: Number(r.totalScore), maxScore: Number(r.maxScore), overallRank: r.overallRank, resultId: r.id } : null,
      action,
    });
  }
  return out;
}

// ------------------------------------------------------------------ enter
export async function enterExam(student: Student, user: User, sessionId: number, ip: string, userAgent: string | null) {
  const session = await loadSession(sessionId);
  await assertEligible(student, user, session);
  let attempt = await findAttempt(student, sessionId);
  if (attempt && attempt.status !== "in_progress") throw conflict("You have already submitted this examination.");
  if (session.status === "stopped" && attempt) return { attemptId: attempt.id };
  if (session.status !== "live") throw conflict(session.status === "ended" ? "This examination has ended." : "The examination opens when the administrator starts it.");

  if (!attempt) {
    const { ExamQuestion, Subject } = db();
    const paper = await ExamQuestion.findAll({ where: { examId: session.examId }, order: [["sortOrder", "ASC"]] });
    if (!paper.length) throw conflict("The question paper is not ready. Contact the examination cell.");
    const subjects = await Subject.findAll({ order: [["sortOrder", "ASC"]] });
    const order: number[] = [];
    for (const sub of subjects) {
      const ids = paper.filter((p) => p.subjectId === sub.id).map((p) => p.questionId);
      order.push(...(session.exam!.shuffleQuestions ? shuffle(ids) : ids));
    }
    const optionOrder: Record<string, number[]> = {};
    for (const id of order) optionOrder[id] = session.exam!.shuffleOptions ? shuffle([0, 1, 2, 3]) : [0, 1, 2, 3];
    try {
      attempt = await db().ExamAttempt.create({
        sessionId,
        studentId: student.id,
        startedAt: new Date(),
        submittedAt: null,
        lastActivityAt: new Date(),
        questionOrder: order,
        optionOrder,
        submissionCode: null,
        ipAddress: ip.slice(0, 45),
        userAgent: userAgent?.slice(0, 255) ?? null,
      });
    } catch {
      // Two tabs racing: the unique (session, student) index keeps one attempt.
      attempt = await findAttempt(student, sessionId);
      if (!attempt) throw conflict("Could not start the examination. Try again.");
    }
    await audit({ action: "exam.entered", message: `${user.name} entered the examination`, actor: user, entityType: "session", entityId: sessionId, ip });
  } else {
    await attempt.update({ lastActivityAt: new Date() });
  }
  return { attemptId: attempt.id };
}

// ------------------------------------------------------------------ paper
export async function getPaper(student: Student, user: User, sessionId: number) {
  const session = await loadSession(sessionId);
  await assertEligible(student, user, session);
  const attempt = await findAttempt(student, sessionId);
  if (!attempt) throw conflict("Start the examination first.");

  const { Question: Q, Subject, AttemptAnswer } = db();
  const [questions, subjects, answers] = await Promise.all([
    Q.findAll({ where: { id: attempt.questionOrder } }),
    Subject.findAll({ order: [["sortOrder", "ASC"]] }),
    AttemptAnswer.findAll({ where: { attemptId: attempt.id } }),
  ]);
  const byId = new Map(questions.map((q) => [q.id, q]));
  const subjectById = new Map(subjects.map((s) => [s.id, s]));

  const items = attempt.questionOrder.map((id, index) => {
    const q = byId.get(id)!;
    const order = attempt.optionOrder[id] ?? [0, 1, 2, 3];
    const ans = answers.find((a) => a.questionId === id);
    const opts = q.options;
    return {
      id,
      number: index + 1,
      subjectId: q.subjectId,
      text: q.questionText,
      imageUrl: q.imagePath ? `/api/files/${q.imagePath}` : null,
      options: order.map((orig) => opts[orig]),
      selected: ans && ans.selectedOption !== null ? order.indexOf(ans.selectedOption) : null,
      markedForReview: ans?.markedForReview ?? false,
      visited: !!ans,
    };
  });

  const sections: { subjectId: number; code: string; name: string; from: number; to: number }[] = [];
  items.forEach((it, i) => {
    const last = sections[sections.length - 1];
    if (last && last.subjectId === it.subjectId) last.to = i;
    else {
      const sub = subjectById.get(it.subjectId);
      sections.push({ subjectId: it.subjectId, code: sub?.code ?? "", name: sub?.name ?? "", from: i, to: i });
    }
  });

  const rules = await getSetting("exam_rules");
  return {
    sessionId,
    exam: {
      title: session.exam!.title,
      code: session.exam!.code,
      durationMinutes: session.exam!.durationMinutes,
      positiveMarks: Number(session.exam!.positiveMarks),
      negativeMarks: Number(session.exam!.negativeMarks),
      totalQuestions: items.length,
      totalMarks: items.length * Number(session.exam!.positiveMarks),
    },
    batch: { code: session.batch!.code, name: session.batch!.name },
    candidate: {
      name: user.name,
      regNo: student.regNo,
      rollNo: rollNumber(session.exam!.code, session.batch!.code, student.regNo, session.startedAt ?? new Date()),
      photoUrl: student.photoPath ? `/api/files/${student.photoPath}` : null,
      avatarColor: user.avatarColor,
    },
    sections,
    questions: items,
    state: stateOf(session, attempt),
    rules: { maxTabSwitchWarnings: rules.maxTabSwitchWarnings, autoSave: rules.autoSave },
  };
}

function stateOf(session: ExamSession, attempt: ExamAttempt | null) {
  return {
    sessionStatus: session.status,
    remainingSeconds: remainingSeconds(session),
    stoppedAt: session.stoppedAt,
    attemptStatus: attempt?.status ?? null,
    submissionCode: attempt?.submissionCode ?? null,
    tabSwitches: attempt?.tabSwitches ?? 0,
    serverTime: new Date().toISOString(),
  };
}

/** Polled every few seconds: picks up STOP / RESUME / END and the server clock. */
export async function pollState(student: Student, sessionId: number) {
  const session = await loadSession(sessionId);
  const attempt = await findAttempt(student, sessionId);
  if (attempt && attempt.status === "in_progress" && session.status === "live") {
    await attempt.update({ lastActivityAt: new Date() });
  }
  return stateOf(session, attempt);
}

async function openAttempt(student: Student, sessionId: number) {
  const session = await loadSession(sessionId);
  const attempt = await findAttempt(student, sessionId);
  if (!attempt) throw conflict("Start the examination first.");
  if (attempt.status !== "in_progress") throw conflict("Your examination has been submitted. Answers can no longer change.");
  if (session.status === "stopped") throw conflict("The administrator has stopped the examination. Answering is locked.");
  if (session.status !== "live" || remainingSeconds(session) <= 0) throw conflict("The examination is closed.");
  return { session, attempt };
}

// ----------------------------------------------------------------- answers
export async function saveAnswer(
  student: Student,
  sessionId: number,
  input: { questionId: number; selected?: number | null; markedForReview?: boolean }
) {
  const { attempt } = await openAttempt(student, sessionId);
  if (!attempt.questionOrder.includes(input.questionId)) throw notFound("Question");
  const order = attempt.optionOrder[input.questionId] ?? [0, 1, 2, 3];
  const { AttemptAnswer } = db();
  const now = new Date();
  const existing = await AttemptAnswer.findOne({ where: { attemptId: attempt.id, questionId: input.questionId } });
  const changes: { selectedOption?: number | null; markedForReview?: boolean; answeredAt?: Date | null; visited: boolean } = { visited: true };
  if (input.selected !== undefined) {
    changes.selectedOption = input.selected === null ? null : order[input.selected];
    changes.answeredAt = input.selected === null ? null : now;
  }
  if (input.markedForReview !== undefined) changes.markedForReview = input.markedForReview;
  if (existing) await existing.update(changes);
  else {
    try {
      await AttemptAnswer.create({
        attemptId: attempt.id,
        questionId: input.questionId,
        selectedOption: changes.selectedOption ?? null,
        markedForReview: changes.markedForReview ?? false,
        visited: true,
        answeredAt: changes.answeredAt ?? null,
      });
    } catch (e) {
      // Two requests for the same question raced (e.g. a retry after a slow network): apply as an update.
      if ((e as Error).name !== "SequelizeUniqueConstraintError") throw e;
      await AttemptAnswer.update(changes, { where: { attemptId: attempt.id, questionId: input.questionId } });
    }
  }
  await attempt.update({ lastActivityAt: now });
  return { savedAt: now.toISOString() };
}

// ------------------------------------------------------------------ events
export async function recordEvent(student: Student, user: User, sessionId: number, type: "heartbeat" | "tab_switch" | "reconnect", ip: string) {
  const session = await loadSession(sessionId);
  const attempt = await findAttempt(student, sessionId);
  if (!attempt || attempt.status !== "in_progress") return stateOf(session, attempt);
  const now = new Date();
  if (type === "heartbeat") {
    await attempt.update({ lastActivityAt: now });
  } else if (type === "tab_switch") {
    await attempt.update({ tabSwitches: attempt.tabSwitches + 1, lastActivityAt: now });
    const max = (await getSetting("exam_rules")).maxTabSwitchWarnings;
    await audit({ action: "exam.tab_switch", message: `Tab switch detected: ${user.name} (warning ${attempt.tabSwitches}/${max})`, actor: user, entityType: "session", entityId: sessionId, level: "warning", ip });
  } else {
    const gap = attempt.lastActivityAt ? now.getTime() - new Date(attempt.lastActivityAt).getTime() : 0;
    await attempt.update({ disconnects: attempt.disconnects + 1, lastActivityAt: now });
    const answered = await db().AttemptAnswer.count({ where: { attemptId: attempt.id, selectedOption: { [Op.ne]: null } } });
    await audit({
      action: "exam.reconnected",
      message: `${user.name} reconnected after ${Math.round(gap / 1000)}s; answers saved (${answered})`,
      actor: user,
      entityType: "session",
      entityId: sessionId,
      level: "info",
      ip,
    });
  }
  return stateOf(session, attempt);
}

// ------------------------------------------------------------------ submit
export async function submitAttempt(student: Student, user: User, sessionId: number, ip: string) {
  const session = await loadSession(sessionId);
  const attempt = await findAttempt(student, sessionId);
  if (!attempt) throw conflict("Start the examination first.");
  if (attempt.status === "in_progress") {
    if (session.status !== "live") {
      throw conflict(session.status === "stopped" ? "The examination is stopped. It is submitted when the administrator ends it." : "The examination is closed.");
    }
    await attempt.update({
      status: "submitted",
      submittedAt: new Date(),
      submissionCode: submissionCode(session.exam!.code, session.batch!.code, student.regNo),
    });
    await audit({ action: "exam.submitted", message: `${user.name} (${student.regNo}) submitted the examination`, actor: user, entityType: "session", entityId: sessionId, level: "success", ip });
  }
  return attemptSummary(attempt.id);
}

export async function attemptSummary(attemptId: number) {
  const { ExamAttempt, AttemptAnswer, Question: Q, Subject } = db();
  const attempt = await ExamAttempt.findByPk(attemptId);
  if (!attempt) throw notFound("Attempt");
  const [answers, questions, subjects] = await Promise.all([
    AttemptAnswer.findAll({ where: { attemptId } }),
    Q.findAll({ where: { id: attempt.questionOrder }, attributes: ["id", "subjectId"] }),
    Subject.findAll({ order: [["sortOrder", "ASC"]] }),
  ]);
  const subjectOf = new Map(questions.map((q) => [q.id, q.subjectId]));
  const bySubject = subjects
    .map((s) => {
      const ids = attempt.questionOrder.filter((id) => subjectOf.get(id) === s.id);
      const ans = answers.filter((a) => ids.includes(a.questionId));
      const answered = ans.filter((a) => a.selectedOption !== null).length;
      return { subject: s.name, total: ids.length, answered, review: ans.filter((a) => a.markedForReview).length, unanswered: ids.length - answered };
    })
    .filter((x) => x.total > 0);
  const answered = answers.filter((a) => a.selectedOption !== null).length;
  return {
    status: attempt.status,
    submissionCode: attempt.submissionCode,
    submittedAt: attempt.submittedAt,
    answered,
    review: answers.filter((a) => a.markedForReview).length,
    unanswered: attempt.questionOrder.length - answered,
    bySubject,
  };
}
