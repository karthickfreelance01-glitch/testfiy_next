import "server-only";
import crypto from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { badRequest, notFound } from "@/lib/errors";
import { IMAGE_TYPES } from "@/validations/auth";

/**
 * Local file storage under /storage/uploads (outside /public, so files are
 * only reachable through /api/files with an access check).
 *   photos/     student photographs   (admins + the owning student)
 *   questions/  question diagrams     (any signed-in user)
 *   branding/   logo & signature      (public: printed on scorecards)
 *   pdfs/       question PDFs         (admins + signed-in students when visible)
 */
export const UPLOAD_ROOT = path.join(process.cwd(), "storage", "uploads");
export type UploadFolder = "photos" | "questions" | "branding" | "pdfs";

const TYPES: Record<string, string> = { ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".pdf": "application/pdf" };

const MAGIC: Record<string, (b: Buffer) => boolean> = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};

export async function saveImage(file: File, folder: UploadFolder, maxBytes: number): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw badRequest("Upload a JPG or PNG image.");
  if (file.size > maxBytes) throw badRequest(`The image must be ${Math.round(maxBytes / 1024)} KB or smaller.`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (!MAGIC[file.type](buf)) throw badRequest("The file is not a valid JPG or PNG image.");
  const ext = file.type === "image/png" ? "png" : "jpg";
  const name = `${crypto.randomUUID()}.${ext}`;
  await fs.mkdir(path.join(UPLOAD_ROOT, folder), { recursive: true });
  await fs.writeFile(path.join(UPLOAD_ROOT, folder, name), buf);
  return `${folder}/${name}`;
}

/** Resolve a stored relative path safely (no traversal outside UPLOAD_ROOT). */
export async function readUpload(relative: string): Promise<{ data: Buffer; type: string; folder: UploadFolder }> {
  const normalized = path.normalize(relative).replace(/^([/\\])+/, "");
  const full = path.join(UPLOAD_ROOT, normalized);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) throw notFound("File");
  const folder = normalized.split(/[/\\]/)[0] as UploadFolder;
  if (!["photos", "questions", "branding", "pdfs"].includes(folder)) throw notFound("File");
  try {
    const data = await fs.readFile(full);
    return { data, type: TYPES[path.extname(full).toLowerCase()] ?? "image/jpeg", folder };
  } catch {
    throw notFound("File");
  }
}

export async function deleteUpload(relative: string | null | undefined) {
  if (!relative) return;
  const full = path.join(UPLOAD_ROOT, path.normalize(relative));
  if (full.startsWith(UPLOAD_ROOT + path.sep)) await fs.unlink(full).catch(() => {});
}
