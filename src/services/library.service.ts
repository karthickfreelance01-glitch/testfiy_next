import "server-only";
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { Op } from "sequelize";
import { badRequest, notFound } from "@/lib/errors";
import { db, type Question, type QuestionPdf, type User } from "@/models";
import { PDF_SUBJECTS, type PdfSubject } from "@/models/catalog";
import { audit } from "./audit.service";
import { notifyUsers } from "./notification.service";
import { serializeQuestion } from "./question.service";
import { deleteUpload, UPLOAD_ROOT } from "./upload.service";

/** Question PDFs, the question image library, and what students may browse. */

const PDF_MAX = 20 * 1024 * 1024;
const IMAGE_MAX = 5 * 1024 * 1024;

export const serializePdf = (p: QuestionPdf) => ({
  id: p.id,
  title: p.title,
  subject: p.subject,
  size: p.size,
  isVisible: p.isVisible,
  url: `/api/files/${p.filePath}`,
  createdAt: p.createdAt,
});

export const guessSubject = (name: string): PdfSubject =>
  /physics/i.test(name) ? "Physics" : /chemistry/i.test(name) ? "Chemistry" : /biology|botany|zoology/i.test(name) ? "Biology" : "All subjects";

async function store(folder: "pdfs" | "questions", name: string, data: Buffer) {
  await fs.mkdir(path.join(UPLOAD_ROOT, folder), { recursive: true });
  await fs.writeFile(path.join(UPLOAD_ROOT, folder, name), data);
  return `${folder}/${name}`;
}

// --------------------------------------------------------------- PDFs
export async function listPdfs(visibleOnly = false) {
  const rows = await db().QuestionPdf.findAll({ where: visibleOnly ? { isVisible: true } : {}, order: [["createdAt", "DESC"], ["id", "ASC"]] });
  return rows.map(serializePdf);
}

export async function uploadPdfs(admin: User, items: { file: File; title: string; subject: string }[], ip: string) {
  if (!items.length) throw badRequest("Choose at least one PDF file.");
  // Check every file before storing any of them.
  const ready: { data: Buffer; title: string; subject: PdfSubject }[] = [];
  for (const { file, title, subject } of items) {
    if (!/\.pdf$/i.test(file.name)) throw badRequest(`${file.name} is not a PDF file.`);
    if (file.size > PDF_MAX) throw badRequest(`${file.name} is larger than 20 MB.`);
    const data = Buffer.from(await file.arrayBuffer());
    if (!data.subarray(0, 1024).includes("%PDF")) throw badRequest(`${file.name} is not a PDF file.`);
    const name = (title.trim() || file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim()).slice(0, 120);
    ready.push({ data, title: name, subject: PDF_SUBJECTS.includes(subject as PdfSubject) ? (subject as PdfSubject) : guessSubject(name) });
  }
  for (const r of ready) {
    const filePath = await store("pdfs", `${crypto.randomUUID()}.pdf`, r.data);
    await db().QuestionPdf.create({ title: r.title, subject: r.subject, filePath, size: r.data.length, createdBy: admin.id });
  }
  const students = await db().User.findAll({ where: { role: "student", status: "active" }, attributes: ["id"] });
  await notifyUsers(students.map((s) => s.id), {
    type: "questions.pdf",
    title: "New in Question Bank",
    message: ready.length === 1 ? ready[0].title : `${ready.length} question PDFs were added`,
    icon: "file-text",
    tone: "gold",
    link: "/student/question-bank",
  });
  await audit({ action: "pdf.uploaded", message: `${ready.length} question PDF(s) uploaded`, actor: admin, entityType: "question_pdf", ip });
  return { added: ready.length };
}

export async function updatePdf(admin: User, id: number, input: { title?: string; subject?: PdfSubject; isVisible?: boolean }, ip: string) {
  const pdf = await db().QuestionPdf.findByPk(id);
  if (!pdf) throw notFound("PDF");
  await pdf.update(input);
  await audit({ action: "pdf.updated", message: `Updated question PDF "${pdf.title}"`, actor: admin, entityType: "question_pdf", entityId: id, ip });
  return serializePdf(pdf);
}

export async function deletePdf(admin: User, id: number, ip: string) {
  const pdf = await db().QuestionPdf.findByPk(id);
  if (!pdf) throw notFound("PDF");
  await pdf.destroy();
  await deleteUpload(pdf.filePath);
  await audit({ action: "pdf.deleted", message: `Deleted question PDF "${pdf.title}"`, actor: admin, entityType: "question_pdf", entityId: id, level: "warning", ip });
}

// ------------------------------------------------------- image library
export async function listImages() {
  const rows = await db().QuestionImage.findAll({ order: [["createdAt", "DESC"], ["name", "ASC"]] });
  const used = await db().Question.findAll({ where: { imagePath: { [Op.ne]: null } }, attributes: ["imagePath"] });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    path: r.filePath,
    size: r.size,
    url: `/api/files/${r.filePath}`,
    usedIn: used.filter((q) => q.imagePath === r.filePath).length,
    createdAt: r.createdAt,
  }));
}

function imageExtension(data: Buffer): "png" | "jpg" | "webp" | "gif" | null {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "jpg";
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") return "webp";
  if (data.toString("latin1", 0, 4) === "GIF8") return "gif";
  return null;
}

/** Images keep a readable file name, because that name is typed into import sheets. */
export async function uploadImages(admin: User, files: File[], ip: string) {
  if (!files.length) throw badRequest("Choose at least one image.");
  const added: string[] = [];
  const skipped: { name: string; reason: string }[] = [];
  const taken = new Set((await db().QuestionImage.findAll({ attributes: ["name"] })).map((r) => r.name.toLowerCase()));
  for (const file of files) {
    if (file.size > IMAGE_MAX) {
      skipped.push({ name: file.name, reason: "Larger than 5 MB" });
      continue;
    }
    const data = Buffer.from(await file.arrayBuffer());
    const ext = imageExtension(data);
    if (!ext) {
      skipped.push({ name: file.name, reason: "Not a PNG, JPG, WEBP or GIF image" });
      continue;
    }
    const dot = file.name.lastIndexOf(".");
    const base =
      (dot > 0 ? file.name.slice(0, dot) : file.name)
        .normalize("NFC")
        .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80) || "image";
    let name = `${base}.${ext}`;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base}-${n}.${ext}`;
    taken.add(name.toLowerCase());
    const filePath = await store("questions", name, data);
    await db().QuestionImage.create({ name, filePath, size: data.length, createdBy: admin.id });
    added.push(filePath);
  }
  if (added.length) await audit({ action: "image.uploaded", message: `${added.length} question image(s) uploaded`, actor: admin, entityType: "question_image", ip });
  return { added, skipped };
}

export async function deleteImage(admin: User, id: number, ip: string) {
  const image = await db().QuestionImage.findByPk(id);
  if (!image) throw notFound("Image");
  const used = await db().Question.count({ where: { imagePath: image.filePath } });
  if (used) await db().Question.update({ imagePath: null }, { where: { imagePath: image.filePath } });
  await image.destroy();
  await deleteUpload(image.filePath);
  await audit({ action: "image.deleted", message: `Deleted question image ${image.name}${used ? ` (removed from ${used} question(s))` : ""}`, actor: admin, entityType: "question_image", entityId: id, level: "warning", ip });
  return { removedFrom: used };
}

// ------------------------------------------------------------- students
/**
 * A question stays hidden while it sits in the paper of an examination that is
 * not over for every batch. `over` lists the questions of finished papers.
 */
export async function examQuestionSets() {
  const { ExamQuestion, ExamSession } = db();
  const sessions = await ExamSession.findAll({ attributes: ["examId", "status"] });
  const finished = new Map<number, boolean>();
  for (const s of sessions) finished.set(s.examId, (finished.get(s.examId) ?? true) && s.status === "ended");
  const links = await ExamQuestion.findAll({ attributes: ["examId", "questionId"] });
  const hidden = new Set<number>();
  const over = new Set<number>();
  for (const l of links) (finished.get(l.examId) ? over : hidden).add(l.questionId);
  for (const id of hidden) over.delete(id);
  return { hidden, over };
}

async function activeQuestions(): Promise<Question[]> {
  const { Question: Q, Subject, Topic } = db();
  return Q.findAll({
    where: { status: "active" },
    include: [
      { model: Subject, as: "subject" },
      { model: Topic, as: "topic" },
    ],
    order: [["createdAt", "DESC"], ["code", "ASC"]],
  });
}

export async function studentQuestionBank() {
  const { hidden } = await examQuestionSets();
  const rows = (await activeQuestions()).filter((q) => !hidden.has(q.id));
  return { pdfs: await listPdfs(true), questions: rows.map((q) => serializeQuestion(q)) };
}

/** Practice uses questions of examinations that are already over. */
export async function practiceQuestions() {
  const { over } = await examQuestionSets();
  return (await activeQuestions()).filter((q) => over.has(q.id)).map((q) => serializeQuestion(q));
}
