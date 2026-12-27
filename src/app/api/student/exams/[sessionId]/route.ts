import { api, intParam } from "@/lib/api";
import { forbidden, notFound } from "@/lib/errors";
import { db } from "@/models";
import { examTotals } from "@/services/exam.service";
import { getSetting } from "@/services/settings.service";

/** Instructions for one of the student's sessions (counts, marking, duration). */
export const GET = api<{ sessionId: string }>(
  async ({ params, student }) => {
    const { ExamSession, Exam, ExamSubject, Subject, Batch, ExamAttempt } = db();
    const s = await ExamSession.findByPk(intParam(params.sessionId), {
      include: [
        { model: Exam, as: "exam", include: [{ model: ExamSubject, as: "subjects", include: [{ model: Subject, as: "subject" }] }] },
        { model: Batch, as: "batch" },
      ],
    });
    if (!s || !s.exam) throw notFound("Examination");
    const attempt = await ExamAttempt.findOne({ where: { sessionId: s.id, studentId: student!.id } });
    if (s.batchId !== student!.batchId && !attempt) throw forbidden("This examination is not assigned to your batch.");
    const rules = await getSetting("exam_rules");
    const e = s.exam;
    return {
      sessionId: s.id,
      status: s.status,
      exam: {
        code: e.code,
        title: e.title,
        instructions: e.instructions,
        durationMinutes: e.durationMinutes,
        positiveMarks: Number(e.positiveMarks),
        negativeMarks: Number(e.negativeMarks),
        allowResume: e.allowResume,
        ...examTotals(e),
        subjects: (e.subjects ?? [])
          .slice()
          .sort((a, b) => (a.subject?.sortOrder ?? 0) - (b.subject?.sortOrder ?? 0))
          .map((x) => ({ code: x.subject?.code ?? "", name: x.subject?.name ?? "", questionCount: x.questionCount })),
      },
      batch: { code: s.batch?.code ?? "", name: s.batch?.name ?? "" },
      scheduledDate: s.scheduledDate,
      startTime: s.startTime,
      endTime: s.endTime,
      attempt: attempt ? { status: attempt.status } : null,
      maxTabSwitchWarnings: rules.maxTabSwitchWarnings,
    };
  },
  { auth: "student" }
);
