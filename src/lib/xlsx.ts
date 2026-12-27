import "server-only";
import { inflateRawSync } from "zlib";

/**
 * Just enough of the .xlsx format to read an import sheet: an .xlsx file is a
 * zip of XML parts, and the values of the first worksheet are all we need.
 */

const MAX_PART = 20 * 1024 * 1024;

function unzip(buf: Buffer): Map<string, () => string> {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file");
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const parts = new Map<string, () => string>();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10);
    const packed = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const skip = buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLength);
    parts.set(name, () => {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const data = buf.subarray(start, start + packed);
      return (method === 0 ? data : inflateRawSync(data, { maxOutputLength: MAX_PART })).toString("utf8");
    });
    at += 46 + nameLength + skip;
  }
  return parts;
}

const unescape = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|lt|gt|quot|apos|amp);/gi, (_, e: string) => {
    if (e[0] === "#") return String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" } as Record<string, string>)[e.toLowerCase()];
  });

/** All text runs inside a shared-string or inline-string element (phonetic hints left out). */
const textOf = (xml: string) =>
  [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map((m) => unescape(m[1] ?? "")).join("");

/** "C7" -> 2 */
const column = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export function parseXlsx(buf: Buffer): string[][] {
  const parts = unzip(buf);
  const sheetName = [...parts.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(/\d+/.exec(a)![0]) - Number(/\d+/.exec(b)![0]))[0];
  if (!sheetName) throw new Error("no worksheet");
  const shared = [...(parts.get("xl/sharedStrings.xml")?.() ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));

  const rows: string[][] = [];
  for (const row of parts.get(sheetName)!().matchAll(/<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const cells: string[] = [];
    for (const c of (row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const [, attrs, inner = ""] = c;
      const ref = /\br="([A-Z]+\d+)"/.exec(attrs)?.[1];
      const type = /\bt="(\w+)"/.exec(attrs)?.[1];
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = textOf(inner);
      else if (v !== undefined) value = unescape(v);
      const i = ref ? column(ref) : cells.length;
      if (i >= 0 && i < 100) cells[i] = value;
    }
    const line = Array.from(cells, (x) => x ?? "");
    if (line.some((x) => x.trim())) rows.push(line);
    if (rows.length > 5000) break;
  }
  return rows;
}
