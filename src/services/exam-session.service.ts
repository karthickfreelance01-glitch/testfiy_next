import "server-only";
import { Op, QueryTypes } from "sequelize";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { submissionCode } from "@/lib/ids";
import { db, type ExamSession, type User } from "@/models";
import { audit } from "./audit.service";
import { sendTemplate } from "./email.service";
import { evaluateSession, sessionResultStats } from "./evaluation.service";
import { ensurePaper, examTotals, serializeSession } from "./exam.service";
import { notifyUsers } from "./notification.service";
import { getSetting } from "./settings.service";

/**
 * Live examination control. The server clock is the only authority:
 *   START  scheduled -> live      endsAt = now + duration
 *   STOP   live -> stopped        remainingSeconds frozen
 *   RESUME stopped -> live        endsAt = now + remainingSeconds (if allowed)
 *   END    live|stopped -> ended  all open attempts auto-submitted, evaluated
 * A live session whose time is up is ended lazily on the next request.
 * Results: not_ready -> pending (approval required) -> approved -> published.
 */

export const DISCONNECT_AFTER_MS = 30_000;

export function remainingSeconds(s: ExamSession, now = Date.now()): number {
  if (s.status === "live" && s.endsAt) return Math.max(0, Math.floor((new Date(s.endsAt).getTime() - now) / 1000));
  if (s.status === "stopped") return Math.max(0, s.remainingSeconds ?? 0);
  if (s.status === "scheduled" || s.status === "draft") return (s.exam?.durationMinutes ?? 0) * 60;
  return 0;
}

async function loadSession(id: number) {
  const { ExamSession: ES, Exam, Batch } = db();
  const s = await ES.findByPk(id, { include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }] });
  if (!s || !s.exam || !s.batch) throw notFound("Examination session");
  return s;
}

/** Students who sit this session: the batch's and the individually assigned ones (paid, not blocked). */
async function sessionStudents(session: ExamSession) {
  const { Student: S, User: U, SessionStudent } = db();
  const extra = (await SessionStudent.findAll({ where: { sessionId: session.id } })).map((x) => x.studentId);
  return S.findAll({
    where: { [Op.or]: [{ batchId: session.batchId }, { id: extra }], paymentStatus: "paid" },
    include: [{ model: U, as: "user", required: true, where: { status: { [Op.in]: ["active", "pending"] } } }],
    order: [["regNo", "ASC"]],
  });
}

async function tellStudents(session: ExamSession, n: { type: string; title: string; message: string; icon: string; tone: string; link?: string }) {
  const students = await sessionStudents(session);
  await notifyUsers(students.map((s) => s.userId), { ...n, link: n.link ?? "/student/exams" });
  return students;
}

/** End a session: auto-submit open attempts and evaluate. Idempotent. */
async function endSession(session: ExamSession, actor: User | null, reason: "admin" | "time_up", ip?: string) {
  const { sequelize, ExamSession: ES, ExamAttempt, Student: S, Batch } = db();
  const rules = await getSetting("exam_rules");
  let ended = false;
  await sequelize.transaction(async (transaction) => {
    const s = await ES.findByPk(session.id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!s || s.status === "ended") return;
    const open = await ExamAttempt.findAll({
      where: { sessionId: s.id, status: "in_progress" },
      include: [{ model: S, as: "student", paranoid: false }],
      transaction,
    });
    const now = new Date();
    for (const a of open) {
      await a.update(
        { status: "auto_submitted", submittedAt: now, submissionCode: submissionCode(session.exam!.code, session.batch!.code, a.student!.regNo) },
        { transaction }
      );
    }
    await s.update(
      { status: "ended", endedAt: now, endsAt: s.endsAt && s.endsAt < now ? s.endsAt : now, remainingSeconds: 0, resultStatus: "pending" },
      { transaction }
    );
    const count = await evaluateSession(s.id, transaction);
    if (!rules.requireResultApproval) await s.update({ resultStatus: "approved", approvedAt: now }, { transaction });
    const stillLive = await ES.count({ where: { batchId: s.batchId, status: { [Op.in]: ["live", "stopped"] } }, transaction });
    if (!stillLive) await Batch.update({ status: "completed" }, { where: { id: s.batchId, status: "live" }, transaction });
    await audit({
      action: "exam.ended",
      message:
        reason === "admin"
          ? `<b>Admin ended</b> the examination; ${count} attempt(s) evaluated (${open.length} auto-submitted)`
          : `Time is up. The examination ended automatically; ${count} attempt(s) evaluated`,
      actor,
      entityType: "session",
      entityId: s.id,
      level: "info",
      ip,
      transaction,
    });
    ended = true;
  });
  if (ended) {
    await tellStudents(session, {
      type: "exam.completed",
      title: "Examination completed",
      message: `${session.exam!.title} has ended. Your answers were submitted.`,
      icon: "flag",
      tone: "gold",
    });
  }
}

/** Apply the clock: a live session past its end time is ended now. */
export async function syncSession(session: ExamSession): Promise<ExamSession> {
  if (session.status === "live" && session.endsAt && new Date(session.endsAt).getTime() <= Date.now()) {
    const rules = await getSetting("exam_rules");
    if (rules.autoSubmitOnTimeUp) {
      await endSession(session, null, "time_up");
    } else {
      await session.update({ status: "stopped", stoppedAt: new Date(), remainingSeconds: 0 });
    }
    return loadSession(session.id);
  }
  return session;
}

export async function getSessionForControl(id: number) {
  const s = await syncSession(await loadSession(id));
  return sessionOverview(s);
}

async function sessionOverview(s: ExamSession) {
  const { ExamSubject, Subject } = db();
  const subjects = await ExamSubject.findAll({ where: { examId: s.examId }, include: [{ model: Subject, as: "subject" }] });
  s.exam!.subjects = subjects;
  const totals = examTotals(s.exam!);
  const monitor = await monitorSession(s);
  return {
    session: serializeSession(s),
    exam: {
      id: s.exam!.id,
      code: s.exam!.code,
      title: s.exam!.title,
      durationMinutes: s.exam!.durationMinutes,
      positiveMarks: Number(s.exam!.positiveMarks),
      negativeMarks: Number(s.exam!.negativeMarks),
      allowResume: s.exam!.allowResume,
      ...totals,
    },
    batch: { id: s.batch!.id, code: s.batch!.code, name: s.batch!.name },
    remainingSeconds: remainingSeconds(s),
    serverTime: new Date().toISOString(),
    stats: monitor.stats,
    progress: monitor.progress,
    results: s.status === "ended" ? await sessionResultStats(s.id) : null,
    log: await activityLog(s.id, 30),
  };
}

// ------------------------------------------------------------------ actions
export async function controlSession(admin: User, id: number, action: "start" | "stop" | "resume" | "end" | "approve" | "publish" | "recalculate", ip: string) {
  let s = await syncSession(await loadSession(id));
  const exam = s.exam!;
  const now = new Date();

  switch (action) {
    case "start": {
      if (s.status !== "scheduled") throw conflict(s.status === "draft" ? "Schedule the examination before starting it." : "This examination has already started.");
      const busy = await db().ExamSession.count({ where: { batchId: s.batchId, status: { [Op.in]: ["live", "stopped"] }, id: { [Op.ne]: s.id } } });
      if (busy) throw conflict(`${s.batch!.name} already has an examination in progress.`);
      await ensurePaper(exam);
      await s.update({ status: "live", startedAt: now, endsAt: new Date(now.getTime() + exam.durationMinutes * 60_000), stoppedAt: null, remainingSeconds: null, registrationOpen: false });
      await db().Batch.update({ status: "live" }, { where: { id: s.batchId } });
      await audit({ action: "exam.started", message: `<b>Admin started</b> ${exam.title} for ${s.batch!.name}`, actor: admin, entityType: "session", entityId: s.id, level: "success", ip });
      const students = await tellStudents(s, { type: "exam.started", title: "Examination started", message: `${exam.title} is now LIVE for ${s.batch!.name}. Go to My Examination to begin.`, icon: "radio", tone: "rose" });
      for (const st of students) void sendTemplate("exam.started", st.user!.email, { name: st.user!.name, exam_title: exam.title }).catch(() => {});
      break;
    }
    case "stop": {
      if (s.status !== "live") throw conflict("Only a live examination can be stopped.");
      await s.update({ status: "stopped", stoppedAt: now, remainingSeconds: remainingSeconds(s, now.getTime()) });
      await audit({ action: "exam.stopped", message: "<b>Admin stopped</b> the examination; answers locked & saved", actor: admin, entityType: "session", entityId: s.id, level: "danger", ip });
      await tellStudents(s, { type: "exam.stopped", title: "Examination stopped", message: `The administrator stopped ${exam.title}. Your answers were saved.`, icon: "circle-stop", tone: "rose" });
      break;
    }
    case "resume": {
      if (s.status !== "stopped") throw conflict("Only a stopped examination can be resumed.");
      if (!exam.allowResume) throw conflict("Resuming is not allowed for this examination. End it instead.");
      const left = s.remainingSeconds ?? 0;
      if (left <= 0) throw conflict("No time is left. End the examination instead.");
      await s.update({ status: "live", endsAt: new Date(now.getTime() + left * 1000), stoppedAt: null, remainingSeconds: null });
      await audit({ action: "exam.resumed", message: `<b>Admin resumed</b> the examination with ${Math.round(left / 60)} min left`, actor: admin, entityType: "session", entityId: s.id, level: "warning", ip });
      await tellStudents(s, { type: "exam.resumed", title: "Examination resumed", message: `${exam.title} has resumed. Continue from where you stopped.`, icon: "rotate-cw", tone: "gold" });
      break;
    }
    case "end": {
      if (!["live", "stopped"].includes(s.status)) throw conflict("Only a live or stopped examination can be ended.");
      await endSession(s, admin, "admin", ip);
      break;
    }
    case "approve": {
      if (s.status !== "ended") throw conflict("End the examination before confirming results.");
      if (s.resultStatus === "published") throw conflict("Results are already published.");
      await s.update({ resultStatus: "approved", approvedAt: now, approvedBy: admin.id });
      await audit({ action: "result.approved", message: `Results confirmed for ${exam.title} · ${s.batch!.name}`, actor: admin, entityType: "session", entityId: s.id, level: "success", ip });
      break;
    }
    case "publish": {
      if (s.status !== "ended") throw conflict("End the examination before publishing results.");
      const rules = await getSetting("exam_rules");
      if (s.resultStatus === "published") throw conflict("Results are already published.");
      if (rules.requireResultApproval && s.resultStatus !== "approved") throw conflict("Confirm (approve) the results before publishing.");
      await publishResults(admin, s, ip);
      break;
    }
    case "recalculate": {
      if (s.status !== "ended") throw conflict("Results are calculated after the examination ends.");
      const { sequelize } = db();
      const count = await sequelize.transaction((transaction) => evaluateSession(s.id, transaction));
      if (s.resultStatus === "approved") await s.update({ resultStatus: "pending", approvedAt: null, approvedBy: null });
      await audit({ action: "result.recalculated", message: `Results recalculated: ${count} record(s)`, actor: admin, entityType: "session", entityId: s.id, ip });
      break;
    }
    default:
      throw badRequest("Unknown action.");
  }
  s = await loadSession(id);
  return sessionOverview(s);
}

async function publishResults(admin: User, s: ExamSession, ip: string) {
  const { Result: R, Student: S, User: U } = db();
  const now = new Date();
  await s.update({ resultStatus: "published", publishedAt: now, publishedBy: admin.id });
  await R.update({ scorecardGeneratedAt: now }, { where: { sessionId: s.id, scorecardGeneratedAt: null } });
  const results = await R.findAll({ where: { sessionId: s.id }, include: [{ model: S, as: "student", include: [{ model: U, as: "user" }] }] });
  const users = results.map((r) => r.student?.user).filter((u): u is User => !!u);
  await notifyUsers(users.map((u) => u.id), {
    type: "result.published",
    title: "Result published",
    message: `The result of ${s.exam!.title} is published. Download your scorecard.`,
    icon: "trophy",
    tone: "violet",
    link: "/student/results",
  });
  for (const u of users) void sendTemplate("result.published", u.email, { name: u.name, exam_title: s.exam!.title }).catch(() => {});
  await audit({ action: "result.published", message: `Result published for ${s.exam!.title} · ${s.batch!.name}; ${users.length} student(s) notified`, actor: admin, entityType: "session", entityId: s.id, level: "success", ip });
}

// --------------------------------------------------------------- monitoring
export type MonitorState = "Not Started" | "Attempting" | "Submitted" | "Disconnected";

export async function monitorSession(s: ExamSession) {
  const { ExamAttempt, ExamQuestion, sequelize } = db();
  const [students, attempts, paperSize] = await Promise.all([
    sessionStudents(s),
    ExamAttempt.findAll({ where: { sessionId: s.id } }),
    ExamQuestion.count({ where: { examId: s.examId } }),
  ]);
  const counts = attempts.length
    ? ((await sequelize.query(
        `SELECT attempt_id AS "attemptId",
                COUNT(*) FILTER (WHERE selected_option IS NOT NULL) AS answered,
                COUNT(*) FILTER (WHERE marked_for_review) AS review
           FROM attempt_answers WHERE attempt_id IN (:ids) GROUP BY attempt_id`,
        { replacements: { ids: attempts.map((a) => a.id) }, type: QueryTypes.SELECT }
      )) as { attemptId: number; answered: string; review: string }[])
    : [];
  const bySubject = attempts.length
    ? ((await sequelize.query(
        `SELECT CASE WHEN s.code IN ('PHY','CHE','BOT','ZOO') THEN s.code ELSE s.short_name END AS code, COUNT(*) AS n
           FROM attempt_answers aa
           JOIN questions q ON q.id = aa.question_id
           JOIN subjects s ON s.id = q.subject_id
          WHERE aa.attempt_id IN (:ids) AND aa.selected_option IS NOT NULL
          GROUP BY 1`,
        { replacements: { ids: attempts.map((a) => a.id) }, type: QueryTypes.SELECT }
      )) as { code: string; n: string }[])
    : [];

  const now = Date.now();
  const live = ["live", "stopped"].includes(s.status);
  const rows = students.map((st) => {
    const a = attempts.find((x) => x.studentId === st.id);
    const c = counts.find((x) => a && Number(x.attemptId) === a.id);
    let state: MonitorState = "Not Started";
    if (a) {
      if (a.status !== "in_progress") state = "Submitted";
      else if (live && s.status === "live" && (!a.lastActivityAt || now - new Date(a.lastActivityAt).getTime() > DISCONNECT_AFTER_MS)) state = "Disconnected";
      else state = "Attempting";
    }
    const answered = Number(c?.answered ?? 0);
    return {
      studentId: st.id,
      name: st.user!.name,
      regNo: st.regNo,
      avatarColor: st.user!.avatarColor,
      state,
      startedAt: a?.startedAt ?? null,
      submittedAt: a?.submittedAt ?? null,
      answered,
      review: Number(c?.review ?? 0),
      unanswered: paperSize - answered,
      progress: paperSize ? Math.round((answered / paperSize) * 100) : 0,
      lastActivityAt: a?.lastActivityAt ?? null,
      tabSwitches: a?.tabSwitches ?? 0,
      disconnects: a?.disconnects ?? 0,
    };
  });
  const started = attempts.length;
  const answeredTotal = rows.reduce((x, r) => x + r.answered, 0);
  return {
    rows,
    paperSize,
    stats: {
      assigned: students.length,
      started,
      attempting: rows.filter((r) => r.state === "Attempting").length,
      submitted: rows.filter((r) => r.state === "Submitted").length,
      disconnected: rows.filter((r) => r.state === "Disconnected").length,
      notStarted: rows.filter((r) => r.state === "Not Started").length,
      tabWarnings: rows.filter((r) => r.tabSwitches > 0).length,
    },
    progress: {
      avgAnswered: started ? Math.round((answeredTotal / started) * 10) / 10 : 0,
      paperSize,
      bySubject: Object.fromEntries(bySubject.map((b) => [b.code, started ? Math.round((Number(b.n) / started) * 10) / 10 : 0])),
    },
  };
}

export async function getMonitor(id: number) {
  const s = await syncSession(await loadSession(id));
  const m = await monitorSession(s);
  return { session: serializeSession(s), exam: { title: s.exam!.title, code: s.exam!.code }, batch: { name: s.batch!.name, code: s.batch!.code }, ...m, serverTime: new Date().toISOString() };
}

export async function activityLog(sessionId: number, limit = 50) {
  const rows = await db().AuditLog.findAll({ where: { entityType: "session", entityId: sessionId }, order: [["createdAt", "DESC"]], limit });
  return rows.map((r) => ({ id: Number(r.id), at: r.createdAt, action: r.action, level: r.level, message: r.message, actor: r.actorName }));
}

/** Sessions offered in the control-centre pickers (most relevant first). */
export async function controlSessions() {
  const { ExamSession: ES, Exam, Batch } = db();
  const rows = await ES.findAll({ include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }], order: [["scheduledDate", "DESC"]] });
  const weight: Record<string, number> = { live: 0, stopped: 1, scheduled: 2, ended: 3, draft: 4 };
  return rows.sort((a, b) => weight[a.status] - weight[b.status]).map(serializeSession);
}
