import { api } from "@/lib/api";
import { db } from "@/models";
import { listSessions } from "@/services/exam.service";
import { CATEGORY_OPTIONS, GENDER_OPTIONS, STATE_OPTIONS } from "@/validations/auth";

/** Shared select options for admin forms. */
export const GET = api(
  async () => {
    const { Batch, Exam, Plan, Subject, Topic } = db();
    const [batches, exams, plans, subjects, sessions] = await Promise.all([
      Batch.findAll({ order: [["code", "ASC"]] }),
      Exam.findAll({ order: [["code", "ASC"]] }),
      Plan.findAll({ order: [["sortOrder", "ASC"]] }),
      Subject.findAll({ include: [{ model: Topic, as: "topics" }], order: [["sortOrder", "ASC"], [{ model: Topic, as: "topics" }, "name", "ASC"]] }),
      listSessions(),
    ]);
    return {
      batches: batches.map((b) => ({ id: b.id, code: b.code, name: b.name, capacity: b.capacity, status: b.status })),
      exams: exams.map((e) => ({ id: e.id, code: e.code, title: e.title })),
      plans: plans.map((p) => ({ id: p.id, code: p.code, name: p.name, price: Number(p.price) })),
      subjects: subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        shortName: s.shortName,
        icon: s.icon,
        tone: s.tone,
        topics: (s.topics ?? []).map((t) => ({ id: t.id, name: t.name, classLevel: t.classLevel, isActive: t.isActive })),
      })),
      sessions,
      genders: GENDER_OPTIONS,
      categories: CATEGORY_OPTIONS,
      states: STATE_OPTIONS,
    };
  },
  { auth: "admin" }
);
