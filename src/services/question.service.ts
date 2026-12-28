import "server-only";
import { Op, fn, col, type WhereOptions } from "sequelize";
import type { z } from "zod";
import { parseCsv } from "@/lib/csv";
import { parseXlsx } from "@/lib/xlsx";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { isCoreSubject } from "@/lib/subjects";
import { db, type Question, type User } from "@/models";
import type { questionSchema, subjectSchema, topicSchema } from "@/validations/admin";
import { questionSchema as questionValidator } from "@/validations/admin";
import { IMAGE_MAX_BYTES } from "@/validations/auth";
import { audit } from "./audit.service";
import { deleteUpload, saveImage } from "./upload.service";

/** Subjects, topics and the question bank (CRUD, preview, CSV import). */

// ----------------------------------------------------------- subjects/topics
export async function listSubjectsWithTopics() {
  const { Subject, Topic, Question: Q } = db();
  const [subjects, counts] = await Promise.all([
    Subject.findAll({ include: [{ model: Topic, as: "topics" }], order: [["sortOrder", "ASC"], [{ model: Topic, as: "topics" }, "name", "ASC"]] }),
    Q.findAll({
      attributes: ["topicId", [fn("COUNT", col("id")), "n"]],
      where: { status: { [Op.ne]: "archived" } },
      group: ["topicId"],
      raw: true,
    }) as unknown as Promise<{ topicId: number; n: string }[]>,
  ]);
  const byTopic = new Map(counts.map((c) => [c.topicId, Number(c.n)]));
  return subjects.map((s) => ({
    id: s.id,
    code: s.code,
    name: s.name,
    shortName: s.shortName,
    icon: s.icon,
    tone: s.tone,
    topics: (s.topics ?? []).map((t) => ({
      id: t.id,
      name: t.name,
      classLevel: t.classLevel,
      isActive: t.isActive,
      questionCount: byTopic.get(t.id) ?? 0,
    })),
  }));
}

/** A short unique code from the name: "Mathematics" → MAT. BIO is the derived Biology total. */
function subjectCode(name: string, taken: string[]): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3) || "SUB";
  const used = new Set([...taken, "BIO", "OTH"]);
  let code = base;
  for (let n = 2; used.has(code); n++) code = `${base}${n}`;
  return code;
}

export async function createSubject(admin: User, input: z.infer<typeof subjectSchema>, ip: string) {
  const { Subject } = db();
  const all = await Subject.findAll();
  const label = input.name.toLowerCase();
  // Import files and reports find subjects by name, so a name must mean only one subject.
  const clash = label === "biology" || SUBJECT_ALIASES[label] || all.some((s) => [s.name, s.shortName].some((n) => n.toLowerCase() === label));
  if (clash) throw badRequest("That subject already exists.", { name: "Already exists" });
  const subject = await Subject.create({
    code: subjectCode(input.name, all.map((s) => s.code)),
    name: input.name,
    shortName: input.name,
    icon: "file-text",
    tone: "gold",
    sortOrder: Math.max(0, ...all.map((s) => s.sortOrder)) + 1,
  });
  await audit({ action: "subject.created", message: `Added subject ${subject.name}`, actor: admin, entityType: "subject", entityId: subject.id, ip });
  return subject;
}

/** Only an added subject that nothing uses yet can be removed. */
export async function deleteSubject(admin: User, id: number, ip: string) {
  const { Subject, Topic, Question: Q, ExamSubject } = db();
  const subject = await Subject.findByPk(id);
  if (!subject) throw notFound("Subject");
  if (isCoreSubject(subject.code)) throw conflict("The four NEET subjects cannot be deleted.");
  const where = { subjectId: id };
  if ((await Topic.count({ where })) || (await Q.count({ where })) || (await ExamSubject.count({ where }))) {
    throw conflict("This subject has topics, questions or examinations. Delete its topics first.");
  }
  await subject.destroy();
  await audit({ action: "subject.deleted", message: `Deleted subject ${subject.name}`, actor: admin, entityType: "subject", entityId: id, level: "warning", ip });
}

export async function saveTopic(admin: User, input: z.infer<typeof topicSchema>, id: number | null, ip: string) {
  const { Topic, Subject } = db();
  if (!(await Subject.findByPk(input.subjectId))) throw badRequest("Select a subject.");
  let topic;
  if (id) {
    topic = await Topic.findByPk(id);
    if (!topic) throw notFound("Topic");
    await topic.update(input);
  } else {
    topic = await Topic.create(input);
  }
  await audit({ action: id ? "topic.updated" : "topic.created", message: `${id ? "Updated" : "Added"} topic ${input.name}`, actor: admin, entityType: "topic", entityId: topic.id, ip });
  return topic;
}

export async function deleteTopic(admin: User, id: number, ip: string) {
  const { Topic, Question: Q } = db();
  const topic = await Topic.findByPk(id);
  if (!topic) throw notFound("Topic");
  const used = await Q.count({ where: { topicId: id } });
  if (used) throw conflict(`This topic has ${used} question(s). Move or delete them first, or mark the topic inactive.`);
  await topic.destroy();
  await audit({ action: "topic.deleted", message: `Deleted topic ${topic.name}`, actor: admin, entityType: "topic", entityId: id, level: "warning", ip });
}

// --------------------------------------------------------------- questions
export function serializeQuestion(q: Question, withAnswer = true) {
  return {
    id: q.id,
    code: q.code,
    subject: q.subject ? { id: q.subject.id, code: q.subject.code, name: q.subject.name, shortName: q.subject.shortName } : null,
    subjectId: q.subjectId,
    topic: q.topic ? { id: q.topic.id, name: q.topic.name } : null,
    topicId: q.topicId,
    difficulty: q.difficulty,
    title: q.title,
    questionText: q.questionText,
    imageUrl: q.imagePath ? `/api/files/${q.imagePath}` : null,
    imagePath: q.imagePath,
    options: q.options,
    ...(withAnswer ? { correctOption: q.correctOption, explanation: q.explanation } : {}),
    positiveMarks: Number(q.positiveMarks),
    negativeMarks: Number(q.negativeMarks),
    status: q.status,
    createdAt: q.createdAt,
  };
}

export interface QuestionListQuery {
  page: number;
  pageSize: number;
  q: string;
  subjectId?: number;
  topicId?: number;
  difficulty?: string;
  status?: string;
  sort?: string;
  order: "asc" | "desc";
}

export async function listQuestions(query: QuestionListQuery) {
  const { Question: Q, Subject, Topic } = db();
  const where: Record<string | symbol, unknown> = {};
  if (query.subjectId) where.subjectId = query.subjectId;
  if (query.topicId) where.topicId = query.topicId;
  if (query.difficulty && query.difficulty !== "all") where.difficulty = query.difficulty;
  where.status = query.status && query.status !== "all" ? query.status : { [Op.ne]: "archived" };
  if (query.q) {
    const like = `%${query.q}%`;
    where[Op.or] = [
      { code: { [Op.iLike]: like } },
      { title: { [Op.iLike]: like } },
      { questionText: { [Op.iLike]: like } },
      { "$topic.name$": { [Op.iLike]: like } },
    ];
  }
  const sorts: Record<string, string> = { code: "code", difficulty: "difficulty", date: "createdAt", status: "status" };
  const { rows, count } = await Q.findAndCountAll({
    where: where as WhereOptions,
    include: [
      { model: Subject, as: "subject" },
      { model: Topic, as: "topic" },
    ],
    order: [[sorts[query.sort ?? "code"] ?? "code", query.order.toUpperCase()]],
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
    subQuery: false,
  });
  const stats = (await Q.findAll({
    // Not col("Question.id"): the production build renames model classes, and the table alias with them.
    attributes: ["subjectId", [fn("COUNT", col("id")), "n"]],
    where: { status: { [Op.ne]: "archived" } },
    group: ["subjectId"],
    raw: true,
  })) as unknown as { subjectId: number; n: string }[];
  const subjects = await Subject.findAll({ order: [["sortOrder", "ASC"]] });
  return {
    rows: rows.map((q) => serializeQuestion(q)),
    total: count,
    stats: subjects.map((s) => ({ id: s.id, code: s.code, name: s.name, icon: s.icon, tone: s.tone, count: Number(stats.find((x) => x.subjectId === s.id)?.n ?? 0) })),
    totalQuestions: stats.reduce((a, x) => a + Number(x.n), 0),
  };
}

export async function getQuestion(id: number) {
  const q = await db().Question.findByPk(id, { include: ["subject", "topic"] });
  if (!q) throw notFound("Question");
  return serializeQuestion(q);
}

/** Next code for a subject: PHY 1xxx, CHE 2xxx, BOT 3xxx, ZOO 4xxx (Q-1048). */
async function nextQuestionCode(subjectId: number): Promise<string> {
  const { Subject, Question: Q } = db();
  const subject = await Subject.findByPk(subjectId);
  if (!subject) throw badRequest("Select a subject.");
  const digit = subject.sortOrder || subject.id;
  const rows = await Q.findAll({ where: { subjectId }, attributes: ["code"] });
  const max = rows.reduce((m, r) => Math.max(m, Number(r.code.replace(/\D/g, "")) || 0), digit * 1000);
  let n = max + 1;
  // Codes are unique across subjects; skip any taken number.
  while (await Q.findOne({ where: { code: `Q-${n}` }, attributes: ["id"] })) n++;
  return `Q-${n}`;
}

async function checkTopic(subjectId: number, topicId: number) {
  const topic = await db().Topic.findByPk(topicId);
  if (!topic || topic.subjectId !== subjectId) throw badRequest("Select a topic from the chosen subject.", { topicId: "Choose a topic" });
}

type QuestionInput = z.infer<typeof questionSchema>;

const toColumns = (input: QuestionInput) => ({
  subjectId: input.subjectId,
  topicId: input.topicId,
  difficulty: input.difficulty,
  status: input.status,
  title: input.title,
  questionText: input.questionText,
  optionA: input.options[0],
  optionB: input.options[1],
  optionC: input.options[2],
  optionD: input.options[3],
  correctOption: input.correctOption,
  positiveMarks: input.positiveMarks,
  negativeMarks: input.negativeMarks,
  explanation: input.explanation,
});

export async function createQuestion(admin: User, input: QuestionInput, image: File | null, ip: string) {
  await checkTopic(input.subjectId, input.topicId);
  const imagePath = image && image.size ? await saveImage(image, "questions", IMAGE_MAX_BYTES) : await libraryImage(input.imagePath);
  try {
    const q = await db().Question.create({
      ...toColumns(input),
      code: await nextQuestionCode(input.subjectId),
      imagePath,
      createdBy: admin.id,
    });
    await audit({ action: "question.created", message: `Added question ${q.code}`, actor: admin, entityType: "question", entityId: q.id, ip });
    return getQuestion(q.id);
  } catch (err) {
    await releaseImage(imagePath);
    throw err;
  }
}

export async function updateQuestion(admin: User, id: number, input: QuestionInput, image: File | null, removeImage: boolean, ip: string) {
  const q = await db().Question.findByPk(id);
  if (!q) throw notFound("Question");
  await checkTopic(input.subjectId, input.topicId);
  const usedInPublished = await isInPublishedExam(id);
  if (usedInPublished && input.correctOption !== q.correctOption) {
    throw conflict("This question is part of a published result. Its answer key cannot change; recalculate after correcting the exam instead.");
  }
  let imagePath = q.imagePath;
  if (image && image.size) imagePath = await saveImage(image, "questions", IMAGE_MAX_BYTES);
  else if (input.imagePath) imagePath = await libraryImage(input.imagePath);
  else if (removeImage) imagePath = null;
  const old = q.imagePath;
  await q.update({ ...toColumns(input), imagePath });
  if (old && old !== imagePath) await releaseImage(old);
  await audit({ action: "question.updated", message: `Updated question ${q.code}`, actor: admin, entityType: "question", entityId: q.id, ip });
  return getQuestion(id);
}

/** An image chosen from the library must still exist there. */
async function libraryImage(imagePath: string | null | undefined): Promise<string | null> {
  if (!imagePath) return null;
  const image = await db().QuestionImage.findOne({ where: { filePath: imagePath } });
  if (!image) throw badRequest("Choose an image from Question Images.", { imagePath: "Image not found" });
  return image.filePath;
}

/** Delete an image file only when neither the library nor another question uses it. */
async function releaseImage(imagePath: string | null | undefined) {
  if (!imagePath) return;
  const { QuestionImage, Question: Q } = db();
  if ((await QuestionImage.count({ where: { filePath: imagePath } })) || (await Q.count({ where: { imagePath } }))) return;
  await deleteUpload(imagePath);
}

async function isInPublishedExam(questionId: number) {
  const { ExamQuestion, ExamSession } = db();
  const links = await ExamQuestion.findAll({ where: { questionId }, attributes: ["examId"] });
  if (!links.length) return false;
  return (await ExamSession.count({ where: { examId: links.map((l) => l.examId), status: { [Op.in]: ["live", "stopped", "ended"] } } })) > 0;
}

/** A question already used in a started examination is archived, not deleted. */
export async function deleteQuestion(admin: User, id: number, ip: string) {
  const { Question: Q, ExamQuestion, AttemptAnswer } = db();
  const q = await Q.findByPk(id);
  if (!q) throw notFound("Question");
  const used = (await isInPublishedExam(id)) || (await AttemptAnswer.count({ where: { questionId: id } })) > 0;
  if (used) {
    await q.update({ status: "archived" });
    await audit({ action: "question.archived", message: `Archived question ${q.code} (used in an examination)`, actor: admin, entityType: "question", entityId: id, level: "warning", ip });
    return { archived: true };
  }
  await ExamQuestion.destroy({ where: { questionId: id } });
  await q.destroy();
  await releaseImage(q.imagePath);
  await audit({ action: "question.deleted", message: `Deleted question ${q.code}`, actor: admin, entityType: "question", entityId: id, level: "warning", ip });
  return { archived: false };
}

// ------------------------------------------------------------------ import
export const IMPORT_COLUMNS = [
  "subject",
  "topic",
  "difficulty",
  "question",
  "option_a",
  "option_b",
  "option_c",
  "option_d",
  "correct_answer",
  "positive_marks",
  "negative_marks",
  "explanation",
  "question_image",
] as const;

export const IMPORT_SAMPLE_ROWS = [
  ["Physics", "Laws of Motion", "Medium", "A block of mass 2 kg rests on a rough inclined plane of angle 30°. The frictional force acting on it is", "9.8 N", "19.6 N", "4.9 N", "Zero", "A", "4", "1", "f = mg sin θ = 2 × 9.8 × 0.5 = 9.8 N", ""],
  ["Zoology", "Human Physiology", "Easy", "Which part of the nephron is impermeable to water?", "Descending limb of loop of Henle", "Ascending limb of loop of Henle", "Collecting duct", "PCT", "B", "4", "1", "", ""],
];

const SUBJECT_ALIASES: Record<string, string> = {
  physics: "PHY",
  phy: "PHY",
  chemistry: "CHE",
  che: "CHE",
  chem: "CHE",
  botany: "BOT",
  bot: "BOT",
  "biology (botany)": "BOT",
  zoology: "ZOO",
  zoo: "ZOO",
  "biology (zoology)": "ZOO",
};

export interface ImportRow {
  row: number;
  subject: string;
  topic: string;
  difficulty: string;
  question: string;
  answer: string;
  marks: string;
  imageUrl: string | null;
  problem: string | null;
}

async function readSheet(file: File): Promise<string[][]> {
  if (!/\.(csv|xlsx)$/i.test(file.name)) throw badRequest("Upload an .xlsx or .csv file.");
  if (file.size > 5 * 1024 * 1024) throw badRequest("The file must be 5 MB or smaller.");
  if (/\.csv$/i.test(file.name)) return parseCsv(await file.text());
  try {
    return parseXlsx(Buffer.from(await file.arrayBuffer()));
  } catch {
    throw badRequest("The Excel file could not be read. Save it again as .xlsx or CSV UTF-8.");
  }
}

/** Check every row of an import file; with `check` nothing is saved. */
export async function importQuestions(admin: User, file: File, ip: string, check = false) {
  const rows = await readSheet(file);
  if (rows.length < 2) throw badRequest("The file has no question rows.");
  const header = rows[0].map((h) => h.replace(/^\uFEFF/, "").trim().toLowerCase().replace(/\s+/g, "_"));
  const missing = IMPORT_COLUMNS.filter((c) => !header.includes(c) && c !== "explanation" && c !== "question_image");
  if (missing.length) throw badRequest(`Missing column(s): ${missing.join(", ")}`);
  const idx = (c: string) => header.indexOf(c);

  const { Subject, Topic, Question: Q, QuestionImage, sequelize } = db();
  const subjects = await Subject.findAll();
  const topics = await Topic.findAll();
  const images = await QuestionImage.findAll();
  const seen = new Set((await Q.findAll({ attributes: ["questionText", "imagePath"] })).map((q) => `${q.questionText.trim().toLowerCase()}|${q.imagePath ?? ""}`));

  const found: ImportRow[] = [];
  let added = 0;

  for (let r = 1; r < rows.length; r++) {
    const cell = (c: string) => (idx(c) >= 0 ? (rows[r][idx(c)] ?? "").trim() : "");
    // The image column takes the library path or just the file name.
    const wanted = cell("question_image").replace(/\\/g, "/").split("/").pop()!.toLowerCase();
    const image = wanted ? images.find((i) => i.name.toLowerCase() === wanted) : undefined;
    const answer = cell("correct_answer").toUpperCase();
    const line: ImportRow = {
      row: r + 1,
      subject: cell("subject"),
      topic: cell("topic"),
      difficulty: cell("difficulty"),
      question: cell("question"),
      answer,
      marks: `+${cell("positive_marks") || 4} / −${cell("negative_marks") || 1}`,
      imageUrl: image ? `/api/files/${image.filePath}` : null,
      problem: null,
    };
    found.push(line);

    const label = cell("subject").toLowerCase();
    const subject = subjects.find((s) => s.code === SUBJECT_ALIASES[label] || [s.name, s.shortName].some((n) => n.toLowerCase() === label));
    if (!subject) {
      line.problem = `Unknown subject "${cell("subject")}"`;
      continue;
    }
    const topic = topics.find((t) => t.subjectId === subject.id && t.name.toLowerCase() === cell("topic").toLowerCase());
    if (!topic) {
      line.problem = `Unknown topic "${cell("topic")}" for ${subject.name}`;
      continue;
    }
    if (wanted && !image) {
      line.problem = "Image not found. Upload it under Question Images first.";
      continue;
    }
    const options = [cell("option_a"), cell("option_b"), cell("option_c"), cell("option_d")];
    const parsed = questionValidator.safeParse({
      subjectId: subject.id,
      topicId: topic.id,
      difficulty: cell("difficulty").toLowerCase() || "medium",
      status: "active",
      title: cell("question").slice(0, 120),
      questionText: cell("question"),
      options,
      correctOption: "ABCD".indexOf(answer.length === 1 ? answer : "X"),
      positiveMarks: cell("positive_marks") || 4,
      negativeMarks: cell("negative_marks") || 1,
      explanation: cell("explanation") || null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      line.problem = issue.path[0] === "correctOption" ? "correct_answer must be A, B, C or D" : issue.message;
      continue;
    }
    if (new Set(options.map((o) => o.toLowerCase())).size < 4) {
      line.problem = "Two options are the same";
      continue;
    }
    const key = `${cell("question").toLowerCase()}|${image?.filePath ?? ""}`;
    if (seen.has(key)) {
      line.problem = "This question is already in the bank or earlier in the file";
      continue;
    }
    seen.add(key);
    if (!check) {
      await sequelize.transaction(async (transaction) => {
        await Q.create(
          { ...toColumns(parsed.data), code: await nextQuestionCode(subject.id), imagePath: image?.filePath ?? null, createdBy: admin.id },
          { transaction }
        );
      });
      added++;
    }
  }
  const skipped = found.filter((l) => l.problem).map((l) => ({ row: l.row, reason: l.problem! }));
  if (!check) {
    await audit({ action: "question.imported", message: `Imported ${added} question(s); ${skipped.length} row(s) skipped`, actor: admin, entityType: "question", meta: { skipped: skipped.slice(0, 50) }, ip });
  }
  return { added, skipped, rows: found, valid: found.length - skipped.length };
}
