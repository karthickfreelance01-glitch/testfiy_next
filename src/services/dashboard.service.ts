import "server-only";
import { Op, QueryTypes } from "sequelize";
import { db, type Student, type User } from "@/models";
import { examTotals, sessionLabel } from "./exam.service";
import { monitorSession, remainingSeconds, syncSession } from "./exam-session.service";
import { serializePayment } from "./payment.service";
import { serializeStudent } from "./student.service";

/** Numbers and charts for the admin and student dashboards. */

const IST = "Asia/Kolkata";
const istDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: IST });
const startOfIstDay = (d = new Date()) => new Date(`${istDay(d)}T00:00:00+05:30`);

export type DashboardRange = "month" | "week" | "year";

function rangeStart(range: DashboardRange) {
  const today = istDay();
  const [y, m] = today.split("-");
  if (range === "week") return new Date(startOfIstDay().getTime() - 6 * 864e5);
  if (range === "year") return new Date(`${y}-01-01T00:00:00+05:30`);
  return new Date(`${y}-${m}-01T00:00:00+05:30`);
}

export async function adminDashboard(range: DashboardRange = "month") {
  const { sequelize, Student: S, User: U, Payment: P, Exam, Batch, ExamSession: ES, ExamAttempt, Result: R } = db();
  const from = rangeStart(range);
  const prevFrom = new Date(from.getTime() - (Date.now() - from.getTime()));
  const today = startOfIstDay();
  const weekAgo = new Date(today.getTime() - 6 * 864e5);

  const [
    totalStudents,
    newInRange,
    newPrevRange,
    paidStudents,
    pendingStudents,
    pendingToday,
    revenue,
    revenueWeek,
    refunds,
    totalExams,
    batches,
    liveSessions,
    endedSessions,
    submissions,
    published,
    awaitingApproval,
  ] = await Promise.all([
    S.count(),
    S.count({ where: { createdAt: { [Op.gte]: from } } }),
    S.count({ where: { createdAt: { [Op.gte]: prevFrom, [Op.lt]: from } } }),
    S.count({ where: { paymentStatus: "paid" } }),
    S.count({ where: { paymentStatus: { [Op.in]: ["pending", "failed"] } } }),
    S.count({ where: { paymentStatus: { [Op.in]: ["pending", "failed"] }, createdAt: { [Op.gte]: today } } }),
    P.sum("amount", { where: { status: { [Op.in]: ["captured", "refunded"] } } }),
    P.sum("amount", { where: { status: { [Op.in]: ["captured", "refunded"] }, paidAt: { [Op.gte]: weekAgo } } }),
    P.sum("refundAmount", { where: { status: "refunded" } }),
    Exam.count(),
    Batch.count(),
    ES.findAll({ where: { status: { [Op.in]: ["live", "stopped"] } }, include: ["exam", "batch"] }),
    ES.count({ where: { status: "ended" } }),
    ExamAttempt.count({ where: { status: { [Op.ne]: "in_progress" } } }),
    ES.count({ where: { resultStatus: "published" } }),
    ES.count({ where: { status: "ended", resultStatus: { [Op.in]: ["pending", "approved"] } } }),
  ]);
  const seededSubmissions = await R.count({ where: { attemptId: null } });

  // Live banner
  let live = null;
  const liveNow = [];
  for (const raw of liveSessions) {
    const s = await syncSession(raw);
    if (!["live", "stopped"].includes(s.status)) continue;
    s.exam = raw.exam;
    s.batch = raw.batch;
    liveNow.push(s);
  }
  if (liveNow[0]) {
    const s = liveNow[0];
    const m = await monitorSession(s);
    live = {
      sessionId: s.id,
      status: s.status,
      exam: s.exam!.title,
      batch: s.batch!.name,
      startedAt: s.startedAt,
      remainingSeconds: remainingSeconds(s),
      ...m.stats,
    };
  }

  // Registrations & revenue, last 6 months
  const monthly = (await sequelize.query(
    `WITH months AS (
       SELECT date_trunc('month', (now() AT TIME ZONE '${IST}')) - (n || ' month')::interval AS m
         FROM generate_series(0, 5) n)
     SELECT to_char(m, 'Mon') AS label,
            (SELECT COUNT(*) FROM students s WHERE s.deleted_at IS NULL
               AND date_trunc('month', s.created_at AT TIME ZONE '${IST}') = m) AS registrations,
            (SELECT COALESCE(SUM(amount), 0) FROM payments p WHERE p.status IN ('captured','refunded')
               AND date_trunc('month', p.paid_at AT TIME ZONE '${IST}') = m) AS revenue
       FROM months ORDER BY m`,
    { type: QueryTypes.SELECT }
  )) as { label: string; registrations: string; revenue: string }[];

  const [captured, created, failed, refunded] = await Promise.all([
    P.count({ where: { status: "captured" } }),
    S.count({ where: { paymentStatus: "pending" } }),
    P.count({ where: { status: "failed" } }),
    P.count({ where: { status: "refunded" } }),
  ]);

  // Average subject score per exam (published or evaluated results)
  const perExam = (await sequelize.query(
    `SELECT e.id, e.title, e.code,
            AVG((r.subject_scores->'PHY'->>'score')::numeric) AS phy,
            AVG((r.subject_scores->'CHE'->>'score')::numeric) AS che,
            AVG((r.subject_scores->'BOT'->>'score')::numeric) AS bot,
            AVG((r.subject_scores->'ZOO'->>'score')::numeric) AS zoo,
            AVG((r.subject_scores->'BIO'->>'score')::numeric) AS bio
       FROM results r JOIN exams e ON e.id = r.exam_id
      GROUP BY e.id, e.title, e.code ORDER BY e.code`,
    { type: QueryTypes.SELECT }
  )) as { id: number; title: string; code: string; phy: string | null; che: string | null; bot: string | null; zoo: string | null; bio: string | null }[];

  const addedAverages = (await sequelize.query(
    `SELECT r.exam_id AS id, k.key AS code, MAX(k.value->>'name') AS name, AVG((k.value->>'score')::numeric) AS avg
       FROM results r CROSS JOIN LATERAL jsonb_each(r.subject_scores) k
      WHERE k.key NOT IN ('PHY','CHE','BOT','ZOO','BIO')
      GROUP BY r.exam_id, k.key ORDER BY k.key`,
    { type: QueryTypes.SELECT }
  )) as { id: number; code: string; name: string | null; avg: string | null }[];

  // Score distribution for the latest exam with results
  const latest = await R.findOne({ order: [["createdAt", "DESC"]], include: ["exam"] });
  let distribution = null;
  if (latest?.exam) {
    const rows = await R.findAll({ where: { examId: latest.examId }, attributes: ["totalScore", "maxScore"] });
    const max = Number(latest.maxScore) || 720;
    const edges = [0, 100, 200, 300, 400, 500, 600, max].map((e) => Math.round((e / 720) * max));
    const labels = edges.slice(0, -1).map((e, i) => `${e}–${edges[i + 1]}`);
    const counts = labels.map((_, i) => rows.filter((r) => {
      const t = Number(r.totalScore);
      return t >= edges[i] && (i === labels.length - 1 ? t <= edges[i + 1] : t < edges[i + 1]);
    }).length);
    distribution = { exam: latest.exam.title, labels, counts };
  }

  const recentStudents = await S.findAll({ include: [{ model: U, as: "user", required: true }, "batch"], order: [["createdAt", "DESC"]], limit: 6 });
  const recentPayments = await P.findAll({
    where: { status: { [Op.ne]: "created" } },
    include: [{ model: S, as: "student", paranoid: false, include: [{ model: U, as: "user", paranoid: false }] }],
    order: [["createdAt", "DESC"]],
    limit: 6,
  });

  const growth = newPrevRange ? Math.round(((newInRange - newPrevRange) / newPrevRange) * 1000) / 10 : null;
  return {
    range,
    live,
    liveCount: liveNow.length,
    stats: {
      totalStudents,
      newInRange,
      growth,
      paidStudents,
      conversion: totalStudents ? Math.round((paidStudents / totalStudents) * 1000) / 10 : 0,
      pendingStudents,
      pendingToday,
      revenue: Number(revenue ?? 0) - Number(refunds ?? 0),
      revenueWeek: Number(revenueWeek ?? 0),
      totalExams,
      batches,
      activeExams: liveNow.length,
      completedExams: endedSessions,
      submissions: submissions + seededSubmissions,
      publishedResults: published,
      awaitingApproval,
    },
    charts: {
      monthly: monthly.map((m) => ({ label: m.label, registrations: Number(m.registrations), revenue: Math.round(Number(m.revenue) / 100) / 10 })),
      paymentStatus: { captured, pending: created, failed, refunded },
      subjectAverages: perExam.map((e) => ({
        exam: e.title.replace("NEET Model Examination", "Model"),
        PHY: e.phy === null ? null : Math.round(Number(e.phy) * 10) / 10,
        CHE: e.che === null ? null : Math.round(Number(e.che) * 10) / 10,
        BOT: e.bot === null ? null : Math.round(Number(e.bot) * 10) / 10,
        ZOO: e.zoo === null ? null : Math.round(Number(e.zoo) * 10) / 10,
        BIO: e.bio === null ? null : Math.round(Number(e.bio) * 10) / 10,
        added: addedAverages
          .filter((a) => a.id === e.id && a.avg !== null)
          .map((a) => ({ code: a.code, name: a.name ?? a.code, avg: Math.round(Number(a.avg) * 10) / 10 })),
      })),
      distribution,
    },
    recentStudents: recentStudents.map(serializeStudent),
    recentPayments: recentPayments.map(serializePayment),
  };
}

export async function studentDashboard(user: User, student: Student) {
  const { ExamSession: ES, Exam, ExamSubject, Batch, ExamAttempt, Result: R, Notification, Plan } = db();
  const plan = student.planId ? await Plan.findByPk(student.planId) : null;
  const batch = student.batchId ? await Batch.findByPk(student.batchId) : null;

  const assigned = (await db().SessionStudent.findAll({ where: { studentId: student.id } })).map((x) => x.sessionId);
  const sessions = student.batchId || assigned.length
    ? await ES.findAll({
        where: { [Op.or]: [...(student.batchId ? [{ batchId: student.batchId }] : []), { id: assigned }], status: { [Op.ne]: "ended" } },
        include: [{ model: Exam, as: "exam", include: [{ model: ExamSubject, as: "subjects" }] }, { model: Batch, as: "batch" }],
        order: [["scheduledDate", "ASC"]],
      })
    : [];
  const attempts = await ExamAttempt.findAll({ where: { studentId: student.id } });

  const upcoming = [];
  let live = null;
  for (const raw of sessions) {
    const s = await syncSession(raw);
    if (s.status === "ended") continue;
    const a = attempts.find((x) => x.sessionId === s.id);
    const totals = examTotals(raw.exam!);
    const item = {
      sessionId: s.id,
      exam: raw.exam!.title,
      code: raw.exam!.code,
      batch: raw.batch!.name,
      scheduledDate: s.scheduledDate,
      startTime: s.startTime,
      endTime: s.endTime,
      status: s.status,
      label: s.status === "draft" ? "Not yet open" : sessionLabel(s),
      attemptStatus: a?.status ?? null,
      ...totals,
    };
    upcoming.push(item);
    if (!live && ["live", "stopped"].includes(s.status)) {
      live = { ...item, startedAt: s.startedAt, remainingSeconds: remainingSeconds(s) };
    }
  }

  const results = await R.findAll({
    where: { studentId: student.id },
    include: [{ model: ES, as: "session", where: { resultStatus: "published" }, include: ["batch"] }, { model: Exam, as: "exam" }],
    order: [["createdAt", "DESC"]],
  });
  const taken = new Set([...attempts.filter((a) => a.status !== "in_progress").map((a) => a.sessionId), ...results.map((r) => r.sessionId)]).size;
  const best = results.reduce<(typeof results)[number] | null>((b, r) => (!b || Number(r.totalScore) > Number(b.totalScore) ? r : b), null);
  const bestRank = results.reduce<(typeof results)[number] | null>((b, r) => (r.overallRank && (!b || r.overallRank < (b.overallRank ?? Infinity)) ? r : b), null);
  const last = results[0] ?? null;

  const notifications = await Notification.findAll({ where: { userId: user.id }, order: [["createdAt", "DESC"]], limit: 4 });

  return {
    user: { name: user.name, email: user.email, avatarColor: user.avatarColor },
    student: {
      regNo: student.regNo,
      mobile: student.mobile,
      category: student.category,
      dob: student.dob,
      city: student.city,
      state: student.state,
      photoUrl: student.photoPath ? `/api/files/${student.photoPath}` : null,
      paymentStatus: student.paymentStatus,
    },
    batch: batch ? { code: batch.code, name: batch.name } : null,
    plan: plan ? { name: plan.name, examsIncluded: plan.examsIncluded } : null,
    live,
    stats: {
      taken,
      examsIncluded: plan?.examsIncluded ?? null,
      bestScore: best ? Number(best.totalScore) : null,
      bestMax: best ? Number(best.maxScore) : null,
      bestRank: bestRank?.overallRank ?? null,
      bestRankExam: bestRank?.exam?.title ?? null,
      accuracy: last?.accuracy !== undefined && last?.accuracy !== null ? Number(last.accuracy) : null,
    },
    upcoming,
    lastResult: last
      ? {
          resultId: last.id,
          exam: last.exam?.title ?? "",
          batch: last.session?.batch?.name ?? "",
          heldOn: last.session?.startedAt ?? last.session?.scheduledDate ?? null,
          totalScore: Number(last.totalScore),
          maxScore: Number(last.maxScore),
          batchRank: last.batchRank,
          batchTotal: last.batchTotal,
          subjectScores: last.subjectScores,
        }
      : null,
    notifications: notifications.map((n) => ({ id: n.id, type: n.type, title: n.title, message: n.message, tone: n.tone, createdAt: n.createdAt })),
  };
}
