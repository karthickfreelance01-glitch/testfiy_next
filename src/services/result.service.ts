import "server-only";
import { Op } from "sequelize";
import { forbidden, notFound } from "@/lib/errors";
import { decimalToWords, fmtDate, numberToWords } from "@/lib/format";
import { scorecardHash } from "@/lib/ids";
import { can } from "@/lib/permissions";
import { isAddedSubject } from "@/lib/subjects";
import { db, type Result, type User } from "@/models";
import type { SubjectScores } from "@/models/attempt";
import { audit } from "./audit.service";
import { appUrl, sendEmail } from "./email.service";
import { sessionResultStats } from "./evaluation.service";
import { getSetting } from "./settings.service";

/** Result review lists, student results, A4 scorecards and public verification. */

const SUBJECT_NAMES: Record<string, string> = {
  PHY: "Physics",
  CHE: "Chemistry",
  BOT: "Biology (Botany)",
  ZOO: "Biology (Zoology)",
  BIO: "Biology (Botany & Zoology)",
};

const score = (s: SubjectScores, code: string) => (s?.[code]?.score ?? null) as number | null;

export function serializeResult(r: Result) {
  const s = r.student;
  const ss = r.subjectScores ?? {};
  return {
    id: r.id,
    sessionId: r.sessionId,
    examId: r.examId,
    studentId: r.studentId,
    rollNo: r.rollNo,
    scorecardNo: r.scorecardNo,
    student: s ? { id: s.id, regNo: s.regNo, name: s.user?.name ?? "", avatarColor: s.user?.avatarColor ?? null, email: s.user?.email ?? "" } : null,
    category: r.category,
    totalScore: Number(r.totalScore),
    maxScore: Number(r.maxScore),
    attempted: r.attempted,
    correct: r.correct,
    incorrect: r.incorrect,
    unattempted: r.unattempted,
    accuracy: r.accuracy === null ? null : Number(r.accuracy),
    percentage: r.percentage === null ? null : Number(r.percentage),
    percentile: r.percentile === null ? null : Number(r.percentile),
    physics: score(ss, "PHY"),
    chemistry: score(ss, "CHE"),
    biology: score(ss, "BIO") ?? ((score(ss, "BOT") ?? 0) + (score(ss, "ZOO") ?? 0)),
    addedScores: Object.entries(ss)
      .filter(([code]) => isAddedSubject(code))
      .map(([code, x]) => ({ code, name: x.name ?? code, score: x.score })),
    subjectScores: ss,
    overallRank: r.overallRank,
    overallTotal: r.overallTotal,
    batchRank: r.batchRank,
    batchTotal: r.batchTotal,
    categoryRank: r.categoryRank,
    qualified: r.qualified,
    scorecardGeneratedAt: r.scorecardGeneratedAt,
    downloads: r.downloads,
  };
}

const resultInclude = () => {
  const { Student: S, User: U } = db();
  return [{ model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }] }];
};

// ---------------------------------------------------------- admin: review
export async function listSessionResults(sessionId: number, q: { page: number; pageSize: number; q: string; sort?: string; order: "asc" | "desc" }) {
  const { Result: R, ExamSession: ES, Exam, Batch } = db();
  const session = await ES.findByPk(sessionId, { include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }] });
  if (!session) throw notFound("Examination session");
  const where: Record<string | symbol, unknown> = { sessionId };
  if (q.q) {
    const like = `%${q.q}%`;
    where[Op.or] = [{ "$student.reg_no$": { [Op.iLike]: like } }, { "$student.user.name$": { [Op.iLike]: like } }, { scorecardNo: { [Op.iLike]: like } }];
  }
  const byTotal = q.sort === "total";
  const { rows, count } = await R.findAndCountAll({
    where,
    include: resultInclude(),
    order: [byTotal ? ["totalScore", q.order.toUpperCase()] : ["batchRank", "ASC"], ["id", "ASC"]],
    limit: q.pageSize,
    offset: (q.page - 1) * q.pageSize,
    subQuery: false,
  });
  const rules = await getSetting("exam_rules");
  return {
    rows: rows.map(serializeResult),
    total: count,
    stats: await sessionResultStats(sessionId),
    session: {
      id: session.id,
      status: session.status,
      resultStatus: session.resultStatus,
      examTitle: session.exam?.title,
      examCode: session.exam?.code,
      batchName: session.batch?.name,
      batchCode: session.batch?.code,
      evaluatedAt: session.evaluatedAt,
      approvedAt: session.approvedAt,
      publishedAt: session.publishedAt,
      requireApproval: rules.requireResultApproval,
    },
  };
}

/** One student's paper with the chosen and the correct option of every question. */
export async function getResultAnswers(sessionId: number, resultId: number | null) {
  const { Result: R, ExamSession: ES, Exam, Batch, ExamQuestion, Question, Subject, AttemptAnswer } = db();
  const session = await ES.findByPk(sessionId, { include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }] });
  if (!session) throw notFound("Examination session");
  const all = await R.findAll({ where: { sessionId }, include: resultInclude(), order: [["batchRank", "ASC"], ["id", "ASC"]] });
  if (!all.length) throw notFound("Result");
  const at = Math.max(0, all.findIndex((r) => r.id === resultId));
  const result = all[at];
  const paper = await ExamQuestion.findAll({
    where: { examId: session.examId },
    include: [{ model: Question, as: "question" }, { model: Subject, as: "subject" }],
    order: [["sortOrder", "ASC"]],
  });
  // Results imported without an online attempt have no answers to show.
  const answers = result.attemptId ? await AttemptAnswer.findAll({ where: { attemptId: result.attemptId } }) : [];
  const chosen = new Map(answers.map((a) => [a.questionId, a.selectedOption]));
  return {
    examTitle: session.exam?.title ?? "",
    batchName: session.batch?.name ?? "",
    result: serializeResult(result),
    previousId: all[(at - 1 + all.length) % all.length].id,
    nextId: all[(at + 1) % all.length].id,
    subjects: paper.reduce<{ id: number; code: string; name: string }[]>((list, p) => {
      if (p.subject && !list.some((s) => s.id === p.subjectId)) list.push({ id: p.subjectId, code: p.subject.code, name: p.subject.name });
      return list;
    }, []),
    questions: paper.map((p, i) => ({
      number: i + 1,
      subjectId: p.subjectId,
      code: p.question!.code,
      text: p.question!.questionText,
      imageUrl: p.question!.imagePath ? `/api/files/${p.question!.imagePath}` : null,
      options: p.question!.options,
      correctOption: p.question!.correctOption,
      selectedOption: chosen.get(p.questionId) ?? null,
      explanation: p.question!.explanation,
    })),
  };
}

export async function exportSessionResults(sessionId: number) {
  const rows = await db().Result.findAll({ where: { sessionId }, include: resultInclude(), order: [["batchRank", "ASC"], ["id", "ASC"]] });
  return rows.map(serializeResult);
}

/** Sessions that have results (for the result and scorecard pickers). */
export async function resultSessions() {
  const { ExamSession: ES, Exam, Batch } = db();
  const rows = await ES.findAll({
    where: { status: "ended" },
    include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }],
    order: [["endedAt", "DESC"], ["scheduledDate", "DESC"]],
  });
  return rows.map((s) => ({
    id: s.id,
    examTitle: s.exam?.title ?? "",
    examCode: s.exam?.code ?? "",
    batchName: s.batch?.name ?? "",
    batchCode: s.batch?.code ?? "",
    resultStatus: s.resultStatus,
    scheduledDate: s.scheduledDate,
  }));
}

// ------------------------------------------------------------- scorecards
export async function listScorecards(sessionId: number, q: string) {
  const { Result: R } = db();
  const where: Record<string | symbol, unknown> = { sessionId };
  if (q) {
    const like = `%${q}%`;
    where[Op.or] = [{ "$student.reg_no$": { [Op.iLike]: like } }, { "$student.user.name$": { [Op.iLike]: like } }, { scorecardNo: { [Op.iLike]: like } }];
  }
  const rows = await R.findAll({ where, include: resultInclude(), order: [["batchRank", "ASC"], ["id", "ASC"]], subQuery: false });
  return rows.map(serializeResult);
}

/** (Re)issue scorecards: refresh the verification hash and issue time. */
export async function generateScorecards(admin: User, sessionId: number, resultId: number | null, ip: string) {
  const { Result: R, ExamSession: ES } = db();
  const session = await ES.findByPk(sessionId);
  if (!session) throw notFound("Examination session");
  const rows = await R.findAll({ where: resultId ? { id: resultId, sessionId } : { sessionId }, include: resultInclude() });
  const now = new Date();
  for (const r of rows) {
    if (!r.scorecardNo || !r.student) continue;
    await r.update({ verifyHash: scorecardHash(r.scorecardNo, r.student.regNo, Number(r.totalScore)), scorecardGeneratedAt: now });
  }
  await audit({ action: "scorecard.generated", message: `${rows.length} scorecard(s) ${resultId ? "regenerated" : "generated"}`, actor: admin, entityType: "session", entityId: sessionId, ip });
  return { generated: rows.length };
}

export async function emailScorecard(admin: User, resultId: number, ip: string) {
  const r = await db().Result.findByPk(resultId, { include: [...resultInclude(), "exam"] });
  if (!r?.student?.user) throw notFound("Result");
  const u = r.student.user;
  await sendEmail({
    to: u.email,
    subject: `Your scorecard: ${r.exam?.title ?? "Model Examination"}`,
    text: `Dear ${u.name},\n\nYour scorecard for ${r.exam?.title ?? "the model examination"} is ready.\nScorecard No.: ${r.scorecardNo}\nTotal: ${Number(r.totalScore)} / ${Number(r.maxScore)}\n\nView and download it: ${appUrl(`/scorecard/${r.id}`)}\nVerify it: ${appUrl(`/verify?sc=${encodeURIComponent(r.scorecardNo ?? "")}`)}\n\nRegards,\nExamination Cell`,
    templateName: "Scorecard",
  });
  await audit({ action: "scorecard.emailed", message: `Scorecard ${r.scorecardNo} emailed to ${u.email}`, actor: admin, entityType: "result", entityId: r.id, ip });
}

/** Full A4 scorecard. Students see their own once published; admins with results access see any. */
export async function getScorecard(resultId: number, viewer: User, countDownload = false) {
  const { Result: R, ExamSession: ES, Exam, Batch, Student: S, User: U, ExamSubject, Subject } = db();
  const r = await R.findByPk(resultId, {
    include: [
      { model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }] },
      { model: ES, as: "session", include: [{ model: Batch, as: "batch" }] },
      { model: Exam, as: "exam" },
    ],
  });
  if (!r || !r.student || !r.session || !r.exam) throw notFound("Scorecard");
  const isOwner = viewer.student?.id === r.studentId;
  const isAdmin = viewer.isAdmin && (can(viewer.role, "results.manage") || can(viewer.role, "scorecards.manage"));
  if (!isAdmin && !(isOwner && r.session.resultStatus === "published")) throw forbidden("This scorecard is not available.");
  if (countDownload && isOwner) await r.increment("downloads");

  const [inst, sc] = await Promise.all([getSetting("institution"), getSetting("scorecard")]);
  const examSubjects = await ExamSubject.findAll({ where: { examId: r.examId }, include: [{ model: Subject, as: "subject" }] });
  const ss = r.subjectScores ?? {};
  const pos = Number(r.exam.positiveMarks);
  const added = Object.keys(ss).filter(isAddedSubject).sort();
  const order = ["PHY", "CHE", "BOT", "ZOO", ...added];
  const nameOf = (code: string) => SUBJECT_NAMES[code] ?? ss[code].name ?? code;
  const analysis = order
    .filter((code) => ss[code])
    .map((code) => {
      const x = ss[code];
      const questions = examSubjects.find((e) => e.subject?.code === code)?.questionCount ?? (x.max ? x.max / pos : null);
      return {
        code,
        name: nameOf(code),
        questions,
        attempted: x.attempted ?? null,
        correct: x.correct ?? null,
        incorrect: x.incorrect ?? null,
        unattempted: x.unattempted ?? null,
        positive: x.positive ?? null,
        negative: x.negative ?? null,
        score: x.score,
        max: x.max,
        accuracy: x.attempted ? Math.round(((x.correct ?? 0) / x.attempted) * 1000) / 10 : null,
      };
    });
  const performance = ["BIO", "CHE", "PHY", ...added]
    .filter((code) => ss[code])
    .map((code) => ({
      code,
      name: nameOf(code),
      score: ss[code].score,
      max: ss[code].max,
      percentage: ss[code].score !== null && ss[code].max ? Math.round(((ss[code].score as number) / ss[code].max) * 10000) / 100 : null,
      percentile: ss[code].percentile ?? null,
    }));
  const u = r.student.user;
  const total = Number(r.totalScore);
  return {
    ...serializeResult(r),
    verifyHash: r.verifyHash,
    verifyUrl: appUrl(`/verify?sc=${encodeURIComponent(r.scorecardNo ?? "")}`),
    exam: { id: r.exam.id, code: r.exam.code, title: r.exam.title, positiveMarks: pos, negativeMarks: Number(r.exam.negativeMarks) },
    batch: { code: r.session.batch?.code ?? "", name: r.session.batch?.name ?? "" },
    candidate: {
      name: u?.name ?? "",
      regNo: r.student.regNo,
      dob: r.student.dob,
      gender: r.student.gender,
      category: r.student.category,
      nationality: r.student.nationality,
      fatherName: r.student.fatherName,
      motherName: r.student.motherName,
      photoUrl: r.student.photoPath ? `/api/files/${r.student.photoPath}` : null,
    },
    examDate: r.session.startedAt ?? r.session.scheduledDate,
    declaredOn: r.session.publishedAt,
    issuedOn: r.scorecardGeneratedAt ?? r.session.publishedAt,
    published: r.session.resultStatus === "published",
    performance,
    analysis,
    totalInWords: `${numberToWords(total)} Only`,
    percentileInWords: r.percentile !== null ? `${decimalToWords(Number(r.percentile))} Only` : null,
    institution: inst,
    template: sc,
  };
}

// -------------------------------------------------------------- student
export async function listStudentResults(studentId: number) {
  const { Result: R, ExamSession: ES, Exam, Batch, ExamAttempt } = db();
  const rows = await R.findAll({
    where: { studentId },
    include: [
      { model: ES, as: "session", include: [{ model: Batch, as: "batch" }] },
      { model: Exam, as: "exam" },
    ],
    order: [["createdAt", "DESC"]],
  });
  const attempts = await ExamAttempt.findAll({ where: { studentId } });
  return rows.map((r) => {
    const published = r.session?.resultStatus === "published";
    const a = attempts.find((x) => x.sessionId === r.sessionId);
    return {
      resultId: r.id,
      sessionId: r.sessionId,
      exam: { title: r.exam?.title ?? "", code: r.exam?.code ?? "" },
      batch: { name: r.session?.batch?.name ?? "", code: r.session?.batch?.code ?? "" },
      heldOn: r.session?.startedAt ?? r.session?.scheduledDate ?? null,
      declaredOn: r.session?.publishedAt ?? null,
      submittedAt: a?.submittedAt ?? null,
      published,
      result: published ? serializeResult(r) : null,
    };
  });
}

// ---------------------------------------------------------------- verify
export async function verifyScorecard(scorecardNo: string) {
  const { Result: R, ExamSession: ES, Exam, Batch, Student: S, User: U } = db();
  const r = await R.findOne({
    where: { scorecardNo: scorecardNo.trim().toUpperCase() },
    include: [
      { model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }] },
      { model: ES, as: "session", include: [{ model: Batch, as: "batch" }] },
      { model: Exam, as: "exam" },
    ],
  });
  if (!r || !r.session || r.session.resultStatus !== "published" || !r.student) return { valid: false as const };
  const expected = scorecardHash(r.scorecardNo!, r.student.regNo, Number(r.totalScore));
  // Seeded legacy scorecards keep the hash printed on them; issued ones must match the HMAC.
  const hashOk = !r.attemptId || r.verifyHash === expected;
  return {
    valid: hashOk,
    scorecardNo: r.scorecardNo,
    candidate: r.student.user?.name ?? "",
    rollNo: r.rollNo,
    exam: r.exam?.title ?? "",
    batch: r.session.batch?.name ?? "",
    totalScore: Number(r.totalScore),
    maxScore: Number(r.maxScore),
    batchRank: r.batchRank,
    overallRank: r.overallRank,
    declaredOn: r.session.publishedAt ? fmtDate(r.session.publishedAt) : null,
    verifyHash: r.verifyHash,
  };
}
