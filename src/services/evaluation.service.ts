import "server-only";
import { Op, type Transaction } from "sequelize";
import { notFound } from "@/lib/errors";
import { rollNumber, scorecardHash, scorecardNumber } from "@/lib/ids";
import { db, type Result } from "@/models";
import type { SubjectScores } from "@/models/attempt";

/**
 * Automatic evaluation, ranking and percentiles.
 *  - Marking is set per examination (default +4 / −1, unanswered 0). A question
 *    marked for review that has an answer is evaluated like any other.
 *  - Ties are broken NEET-style: Biology, then Chemistry, then fewer incorrect
 *    answers, then age (older candidate first).
 *  - Percentile (NTA formula) = 100 × (candidates with score ≤ yours) / total,
 *    to 7 decimal places; "qualified" means the 50th percentile or above.
 *  - Overall rank spans every batch that sat the exam; batch rank is within the
 *    session; category rank is within the exam.
 */

const round2 = (n: number) => Math.round(n * 100) / 100;
const round7 = (n: number) => Math.round(n * 1e7) / 1e7;

/** Score every submitted attempt of a session into results rows. */
export async function evaluateSession(sessionId: number, transaction?: Transaction) {
  const { ExamSession, Exam, Batch, ExamQuestion, Question, Subject, ExamAttempt, AttemptAnswer, Student, Result: R } = db();
  const session = await ExamSession.findByPk(sessionId, {
    include: [{ model: Exam, as: "exam" }, { model: Batch, as: "batch" }],
    transaction,
  });
  if (!session?.exam || !session.batch) throw notFound("Examination session");
  const exam = session.exam;
  const pos = Number(exam.positiveMarks);
  const neg = Number(exam.negativeMarks);

  const paper = await ExamQuestion.findAll({
    where: { examId: exam.id },
    include: [{ model: Question, as: "question", attributes: ["id", "correctOption"] }],
    transaction,
  });
  const subjects = await Subject.findAll({ transaction });
  const codeOf = new Map(subjects.map((s) => [s.id, s.code]));
  const nameOf = new Map(subjects.map((s) => [s.code, s.shortName]));
  const key = new Map(paper.map((p) => [p.questionId, { correct: p.question!.correctOption, subject: codeOf.get(p.subjectId) ?? "OTH" }]));
  const perSubjectCount = new Map<string, number>();
  for (const k of key.values()) perSubjectCount.set(k.subject, (perSubjectCount.get(k.subject) ?? 0) + 1);
  const maxScore = paper.length * pos;

  const attempts = await ExamAttempt.findAll({
    where: { sessionId, status: { [Op.in]: ["submitted", "auto_submitted"] } },
    include: [
      { model: AttemptAnswer, as: "answers" },
      { model: Student, as: "student", paranoid: false },
    ],
    transaction,
  });

  for (const a of attempts) {
    const scores: SubjectScores = {};
    for (const [code, count] of perSubjectCount) {
      scores[code] = { name: nameOf.get(code), score: 0, max: count * pos, attempted: 0, correct: 0, incorrect: 0, unattempted: count, positive: 0, negative: 0 };
    }
    let correct = 0;
    let incorrect = 0;
    for (const ans of a.answers ?? []) {
      const k = key.get(ans.questionId);
      if (!k || ans.selectedOption === null) continue;
      const s = scores[k.subject];
      s.attempted! += 1;
      s.unattempted! -= 1;
      if (ans.selectedOption === k.correct) {
        s.correct! += 1;
        s.positive! += pos;
        correct++;
      } else {
        s.incorrect! += 1;
        s.negative! += neg;
        incorrect++;
      }
      s.score = (s.positive ?? 0) - (s.negative ?? 0);
    }
    if (scores.BOT || scores.ZOO) {
      const b = scores.BOT ?? { score: 0, max: 0 };
      const z = scores.ZOO ?? { score: 0, max: 0 };
      scores.BIO = { score: (b.score ?? 0) + (z.score ?? 0), max: b.max + z.max };
    }
    const attempted = correct + incorrect;
    const total = correct * pos - incorrect * neg;
    const student = a.student!;
    const scorecardNo = scorecardNumber(exam.code, session.batch.code, student.regNo);
    const values = {
      sessionId,
      examId: exam.id,
      studentId: student.id,
      attemptId: a.id,
      rollNo: rollNumber(exam.code, session.batch.code, student.regNo, session.startedAt ?? new Date()),
      scorecardNo,
      verifyHash: scorecardHash(scorecardNo, student.regNo, total),
      totalScore: total,
      maxScore,
      attempted,
      correct,
      incorrect,
      unattempted: paper.length - attempted,
      accuracy: attempted ? round2((correct / attempted) * 100) : 0,
      percentage: maxScore ? round2((total / maxScore) * 100) : 0,
      subjectScores: scores,
      category: student.category,
    };
    const existing = await R.findOne({ where: { sessionId, studentId: student.id }, transaction });
    if (existing) await existing.update(values, { transaction });
    else
      await R.create(
        {
          ...values,
          percentile: null,
          overallRank: null,
          overallTotal: null,
          batchRank: null,
          batchTotal: null,
          categoryRank: null,
          qualified: null,
          scorecardGeneratedAt: null,
        },
        { transaction }
      );
  }

  await rankExam(exam.id, transaction);
  await session.update({ evaluatedAt: new Date() }, { transaction });
  return attempts.length;
}

type Rankable = Result & { _dob: string | null };

const bio = (r: Result) => Number(r.subjectScores?.BIO?.score ?? 0);
const che = (r: Result) => Number(r.subjectScores?.CHE?.score ?? 0);

function compare(a: Rankable, b: Rankable) {
  return (
    Number(b.totalScore) - Number(a.totalScore) ||
    bio(b) - bio(a) ||
    che(b) - che(a) ||
    a.incorrect - b.incorrect ||
    // Older first: earlier date of birth ranks higher; unknown DOB last.
    (a._dob ?? "9999-12-31").localeCompare(b._dob ?? "9999-12-31")
  );
}

/** Competition ranking ("1, 2, 2, 4") over a sorted list using the tie-break comparator. */
function assignRanks(list: Rankable[]): Map<number, number> {
  const ranks = new Map<number, number>();
  list.forEach((r, i) => {
    const prev = list[i - 1];
    ranks.set(r.id, prev && compare(prev, r) === 0 ? ranks.get(prev.id)! : i + 1);
  });
  return ranks;
}

/** Recompute ranks and percentiles for every result of an examination. */
export async function rankExam(examId: number, transaction?: Transaction) {
  const { Result: R, Student } = db();
  const rows = (await R.findAll({
    where: { examId },
    include: [{ model: Student, as: "student", attributes: ["id", "dob", "category"], paranoid: false }],
    transaction,
  })) as Rankable[];
  if (!rows.length) return;
  for (const r of rows) r._dob = r.student?.dob ?? null;

  const sorted = [...rows].sort(compare);
  const overall = assignRanks(sorted);
  const n = rows.length;
  const scores = rows.map((r) => Number(r.totalScore));
  const subjectCodes = [...new Set(rows.flatMap((r) => Object.keys(r.subjectScores ?? {})))];

  const bySession = new Map<number, Rankable[]>();
  const byCategory = new Map<string, Rankable[]>();
  for (const r of sorted) {
    bySession.set(r.sessionId, [...(bySession.get(r.sessionId) ?? []), r]);
    const cat = r.category ?? r.student?.category ?? "General";
    byCategory.set(cat, [...(byCategory.get(cat) ?? []), r]);
  }
  const batchRanks = new Map<number, number>();
  const batchTotals = new Map<number, number>();
  for (const [sessionId, list] of bySession) {
    assignRanks(list).forEach((v, k) => batchRanks.set(k, v));
    batchTotals.set(sessionId, list.length);
  }
  const categoryRanks = new Map<number, number>();
  for (const list of byCategory.values()) assignRanks(list).forEach((v, k) => categoryRanks.set(k, v));

  for (const r of rows) {
    const mine = Number(r.totalScore);
    const percentile = round7((100 * scores.filter((s) => s <= mine).length) / n);
    const subjectScores: SubjectScores = { ...(r.subjectScores ?? {}) };
    for (const code of subjectCodes) {
      const s = subjectScores[code];
      if (!s || s.score === null) continue;
      const all = rows.map((x) => x.subjectScores?.[code]?.score).filter((v): v is number => typeof v === "number");
      subjectScores[code] = { ...s, percentile: round7((100 * all.filter((v) => v <= (s.score as number)).length) / all.length) };
    }
    await r.update(
      {
        overallRank: overall.get(r.id)!,
        overallTotal: n,
        batchRank: batchRanks.get(r.id)!,
        batchTotal: batchTotals.get(r.sessionId)!,
        categoryRank: categoryRanks.get(r.id)!,
        percentile,
        qualified: percentile >= 50,
        subjectScores,
      },
      { transaction }
    );
  }
}

/** Summary numbers for the result-review screen. */
export async function sessionResultStats(sessionId: number) {
  const rows = await db().Result.findAll({ where: { sessionId }, attributes: ["totalScore", "qualified"] });
  const totals = rows.map((r) => Number(r.totalScore));
  return {
    evaluated: rows.length,
    highest: totals.length ? Math.max(...totals) : 0,
    average: totals.length ? round2(totals.reduce((a, b) => a + b, 0) / totals.length) : 0,
    qualified: rows.filter((r) => r.qualified).length,
  };
}
