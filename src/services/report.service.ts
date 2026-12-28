import "server-only";
import { Op, QueryTypes } from "sequelize";
import { badRequest } from "@/lib/errors";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { addedColumns, addedScore } from "@/lib/subjects";
import { db } from "@/models";
import { exportStudents } from "./student.service";
import { exportSessionResults } from "./result.service";

/**
 * Reports: two charts and six tabular reports. Each report is one table
 * (title, headers, rows) that the API serves as CSV (Excel) or as JSON for the
 * printable view (PDF via the browser's Save as PDF).
 */

const IST = "Asia/Kolkata";
export const REPORT_TYPES = ["students", "revenue", "results", "subjects", "questions", "audit"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export interface ReportTable {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number | null)[][];
}

const range = (from?: string, to?: string) => ({
  from: new Date(`${from ?? "2000-01-01"}T00:00:00+05:30`),
  to: new Date(`${to ?? "2999-12-31"}T23:59:59.999+05:30`),
});

export async function reportCharts(from?: string, to?: string) {
  const { sequelize } = db();
  const r = range(from, to);
  const daily = (await sequelize.query(
    `SELECT to_char(paid_at AT TIME ZONE '${IST}', 'YYYY-MM-DD') AS day, SUM(amount) AS total
       FROM payments WHERE status IN ('captured','refunded') AND paid_at BETWEEN :from AND :to
      GROUP BY 1 ORDER BY 1`,
    { replacements: r, type: QueryTypes.SELECT }
  )) as { day: string; total: string }[];
  const categories = (await sequelize.query(
    `SELECT COALESCE(category::text, 'Not stated') AS category, COUNT(*) AS n
       FROM students WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`,
    { type: QueryTypes.SELECT }
  )) as { category: string; n: string }[];
  return {
    daily: daily.map((d) => ({ day: d.day, label: fmtDate(d.day).slice(0, 6), total: Number(d.total) })),
    categories: categories.map((c) => ({ category: c.category, count: Number(c.n) })),
  };
}

export async function buildReport(type: ReportType, opts: { from?: string; to?: string; sessionId?: number; examId?: number }): Promise<ReportTable> {
  const { sequelize, Payment: P, Student: S, User: U, AuditLog, ExamSession: ES, Exam } = db();
  const r = range(opts.from, opts.to);
  const period = opts.from || opts.to ? `${opts.from ? fmtDate(opts.from) : "Start"} – ${opts.to ? fmtDate(opts.to) : "Today"}` : "All dates";

  switch (type) {
    case "students": {
      const rows = await exportStudents({});
      return {
        title: "Student register",
        subtitle: `${rows.length} students`,
        headers: ["Reg. No.", "Name", "Email", "Mobile", "Gender", "Category", "DOB", "City", "State", "Batch", "Plan", "Payment", "Account", "Registered"],
        rows: rows.map((s) => [s.regNo, s.name, s.email, s.mobile, s.gender, s.category, s.dob, s.city, s.state, s.batch?.code ?? "", s.plan?.name ?? "", s.paymentStatus, s.status, fmtDate(s.createdAt)]),
      };
    }
    case "revenue": {
      const payments = await P.findAll({
        where: { status: { [Op.in]: ["captured", "refunded"] }, paidAt: { [Op.between]: [r.from, r.to] } },
        include: [{ model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }] }],
        order: [["paidAt", "ASC"]],
      });
      const rows: (string | number | null)[][] = payments.map((p) => [
        fmtDateTime(p.paidAt),
        p.invoiceNo,
        p.student?.regNo ?? "",
        p.student?.user?.name ?? "",
        p.method,
        Number(p.taxableAmount),
        Number(p.cgst),
        Number(p.sgst),
        Number(p.amount),
        p.refundAmount === null ? 0 : Number(p.refundAmount),
        Number(p.amount) - Number(p.refundAmount ?? 0),
      ]);
      const sum = (i: number) => Math.round(rows.reduce((a, x) => a + Number(x[i] ?? 0), 0) * 100) / 100;
      rows.push(["TOTAL", "", "", "", "", sum(5), sum(6), sum(7), sum(8), sum(9), sum(10)]);
      return {
        title: "Revenue & GST report",
        subtitle: period,
        headers: ["Paid at", "Invoice", "Reg. No.", "Student", "Method", "Taxable (₹)", "CGST 9% (₹)", "SGST 9% (₹)", "Amount (₹)", "Refunded (₹)", "Net (₹)"],
        rows,
      };
    }
    case "results": {
      if (!opts.sessionId) throw badRequest("Choose an examination and batch.");
      const session = await ES.findByPk(opts.sessionId, { include: ["exam", "batch"] });
      const rows = await exportSessionResults(opts.sessionId);
      const added = addedColumns(rows);
      return {
        title: "Examination result sheet",
        subtitle: `${session?.exam?.title ?? ""} · ${session?.batch?.name ?? ""}`,
        headers: ["Batch rank", "Overall rank", "Reg. No.", "Roll No.", "Name", "Category", "Physics", "Chemistry", "Biology", ...added.map((s) => s.name), "Correct", "Incorrect", "Total", "Percentage", "Percentile", "Status"],
        rows: rows.map((x) => [x.batchRank, x.overallRank, x.student?.regNo ?? "", x.rollNo, x.student?.name ?? "", x.category, x.physics, x.chemistry, x.biology, ...added.map((s) => addedScore(x, s.code)), x.correct, x.incorrect, x.totalScore, x.percentage, x.percentile, x.qualified ? "Qualified" : "Not qualified"]),
      };
    }
    case "subjects": {
      const where = opts.examId ? "WHERE r.exam_id = :examId" : "";
      const rows = (await sequelize.query(
        `SELECT e.title, k.code,
                ROUND(AVG((r.subject_scores->k.code->>'score')::numeric), 2) AS avg,
                MAX((r.subject_scores->k.code->>'score')::numeric) AS high,
                ROUND(100.0 * SUM(COALESCE((r.subject_scores->k.code->>'correct')::numeric, 0))
                      / NULLIF(SUM(COALESCE((r.subject_scores->k.code->>'attempted')::numeric, 0)), 0), 1) AS accuracy,
                COUNT(*) AS n
           FROM results r
           JOIN exams e ON e.id = r.exam_id
           CROSS JOIN LATERAL jsonb_object_keys(r.subject_scores) AS k(code)
           ${where}
            ${where ? "AND" : "WHERE"} (r.subject_scores -> k.code) IS NOT NULL
          GROUP BY e.title, e.code, k.code ORDER BY e.code, k.code`,
        { replacements: { examId: opts.examId ?? null }, type: QueryTypes.SELECT }
      )) as { title: string; code: string; avg: string; high: string; accuracy: string | null; n: string }[];
      const topicRows = (await sequelize.query(
        `SELECT t.name AS topic, s.name AS subject, COUNT(*) AS attempted,
                ROUND(100.0 * SUM(CASE WHEN aa.selected_option = q.correct_option THEN 1 ELSE 0 END) / COUNT(*), 1) AS accuracy
           FROM attempt_answers aa
           JOIN exam_attempts ea ON ea.id = aa.attempt_id
           JOIN exam_sessions es ON es.id = ea.session_id
           JOIN questions q ON q.id = aa.question_id
           JOIN topics t ON t.id = q.topic_id
           JOIN subjects s ON s.id = q.subject_id
          WHERE aa.selected_option IS NOT NULL ${opts.examId ? "AND es.exam_id = :examId" : ""}
          GROUP BY t.name, s.name, s.sort_order ORDER BY s.sort_order, t.name`,
        { replacements: { examId: opts.examId ?? null }, type: QueryTypes.SELECT }
      )) as { topic: string; subject: string; attempted: string; accuracy: string }[];
      const added = await db().Subject.findAll({ attributes: ["code", "name"] });
      const names: Record<string, string> = { ...Object.fromEntries(added.map((s) => [s.code, s.name])), PHY: "Physics", CHE: "Chemistry", BOT: "Botany", ZOO: "Zoology", BIO: "Biology (total)" };
      return {
        title: "Subject analysis",
        subtitle: "Average, highest and accuracy by subject and topic",
        headers: ["Examination / Subject", "Area", "Candidates / Answers", "Average", "Highest", "Accuracy %"],
        rows: [
          ...rows.map((x) => [x.title, names[x.code] ?? x.code, Number(x.n), Number(x.avg), Number(x.high), x.accuracy === null ? null : Number(x.accuracy)]),
          ...topicRows.map((t) => [t.subject, t.topic, Number(t.attempted), null, null, Number(t.accuracy)]),
        ],
      };
    }
    case "questions": {
      const rows = (await sequelize.query(
        `SELECT e.code AS exam, q.code, s.name AS subject, t.name AS topic, q.difficulty,
                COUNT(aa.id) FILTER (WHERE aa.selected_option IS NOT NULL) AS attempted,
                COUNT(aa.id) FILTER (WHERE aa.selected_option = q.correct_option) AS correct,
                (SELECT COUNT(*) FROM exam_attempts ea2 JOIN exam_sessions es2 ON es2.id = ea2.session_id
                  WHERE es2.exam_id = e.id AND ea2.status <> 'in_progress') AS candidates
           FROM exam_questions eq
           JOIN exams e ON e.id = eq.exam_id
           JOIN questions q ON q.id = eq.question_id
           JOIN subjects s ON s.id = q.subject_id
           JOIN topics t ON t.id = q.topic_id
           LEFT JOIN exam_attempts ea ON ea.status <> 'in_progress'
                AND ea.session_id IN (SELECT id FROM exam_sessions WHERE exam_id = e.id)
           LEFT JOIN attempt_answers aa ON aa.attempt_id = ea.id AND aa.question_id = q.id
          ${opts.examId ? "WHERE e.id = :examId" : ""}
          GROUP BY e.id, e.code, q.code, s.name, t.name, q.difficulty, eq.sort_order
          ORDER BY e.code, eq.sort_order`,
        { replacements: { examId: opts.examId ?? null }, type: QueryTypes.SELECT }
      )) as { exam: string; code: string; subject: string; topic: string; difficulty: string; attempted: string; correct: string; candidates: string }[];
      return {
        title: "Question difficulty analysis",
        subtitle: "Percentage of candidates answering each question correctly",
        headers: ["Exam", "Question", "Subject", "Topic", "Set difficulty", "Candidates", "Attempted", "Correct", "% correct", "Observed"],
        rows: rows.map((x) => {
          const n = Number(x.candidates);
          const p = n ? Math.round((Number(x.correct) / n) * 1000) / 10 : null;
          const observed = p === null ? "—" : p >= 70 ? "Easy" : p >= 35 ? "Medium" : "Hard";
          return [x.exam, x.code, x.subject, x.topic, x.difficulty, n, Number(x.attempted), Number(x.correct), p, observed];
        }),
      };
    }
    case "audit": {
      const logs = await AuditLog.findAll({
        where: {
          createdAt: { [Op.between]: [r.from, r.to] },
          ...(opts.sessionId ? { entityType: "session", entityId: opts.sessionId } : { action: { [Op.like]: "exam.%" } }),
        },
        order: [["createdAt", "DESC"]],
        limit: 5000,
      });
      const sessions = await ES.findAll({ where: { id: [...new Set(logs.filter((l) => l.entityType === "session").map((l) => l.entityId!))] }, include: [{ model: Exam, as: "exam" }, "batch"] });
      const label = (id: number | null) => {
        const s = sessions.find((x) => x.id === id);
        return s ? `${s.exam?.code} · ${s.batch?.code}` : "";
      };
      return {
        title: "Exam audit log",
        subtitle: period,
        headers: ["Time", "Session", "Event", "Level", "Actor", "Details", "IP"],
        rows: logs.map((l) => [fmtDateTime(l.createdAt), label(l.entityId), l.action, l.level, l.actorName, l.message.replace(/<[^>]+>/g, ""), l.ipAddress]),
      };
    }
  }
}
