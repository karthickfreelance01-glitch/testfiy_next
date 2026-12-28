"use client";

import { Download, FileSpreadsheet, ImageUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { FilePicker, PageHead, Pill, Spinner } from "@/components/ui";
import { useAction } from "@/hooks/use-api";
import { download, http } from "@/lib/client";

interface Row {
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
interface Report {
  added: number;
  valid: number;
  rows: Row[];
  skipped: { row: number; reason: string }[];
}

const COLUMNS: [string, string][] = [
  ["subject", "Physics, Chemistry, Botany, Zoology or a subject you added"],
  ["topic", "A topic of that subject (see Categories)"],
  ["difficulty", "Easy, Medium or Hard"],
  ["question", "The full question text"],
  ["option_a … option_d", "Four different options"],
  ["correct_answer", "A, B, C or D"],
  ["positive_marks, negative_marks", "Usually 4 and 1"],
  ["explanation", "Optional"],
  ["question_image", "Optional: a path copied from Question Images"],
];

export default function ImportQuestionsView() {
  const toast = useToast();
  const { run, busy } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string>();

  const send = (chosen: File, check: boolean) =>
    run(check ? "check" : "import", async () => {
      const body = new FormData();
      body.append("file", chosen);
      try {
        const r = await http.post<Report>(`/api/admin/questions/import${check ? "?check=1" : ""}`, body);
        setReport(r);
        setError(undefined);
        if (!check) {
          setDone(true);
          toast.success("Import complete", `${r.added} question${r.added === 1 ? "" : "s"} added, ${r.skipped.length} row${r.skipped.length === 1 ? "" : "s"} skipped.`);
        }
      } catch (e) {
        setError((e as Error).message);
        if (check) setReport(null);
      }
    });

  const step = done ? 3 : report ? 2 : 1;

  return (
    <AppShell panel="admin" title="Import Questions" crumb="Question Bank">
      <PageHead
        title="Import questions from Excel or CSV"
        sub="Download the template, fill it in, then check the rows before you import them."
        actions={
          <Link className="btn btn-ghost" href="/admin/questions/images">
            <ImageUp /> Question images
          </Link>
        }
      />
      <div className="stepper">
        {["Choose file", "Check rows", "Import"].map((label, i) => (
          <div key={label} className="contents">
            {i > 0 && <div className="bar" />}
            <div className={`s ${i + 1 < step || done ? "done" : i + 1 === step ? "active" : ""}`}>
              <b>{i + 1}</b> {label}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <div className="card-x lg:col-span-7">
          <div className="card-x-head">
            <h5>Question file</h5>
          </div>
          <div className="card-x-body">
            <FilePicker
              accept=".xlsx,.csv"
              maxBytes={5 * 1024 * 1024}
              label={file ? file.name : "Drop a file here or click to choose"}
              hint=".xlsx or .csv · max 5 MB"
              preview={<FileSpreadsheet className="mx-auto w-9 h-9 text-gold" />}
              onFile={(f, e) => {
                setError(e);
                setReport(null);
                setDone(false);
                setFile(f);
                if (f) void send(f, true);
              }}
            />
            {busy === "check" && (
              <p className="text-sm text-ink-3 mt-3 flex items-center gap-2">
                <Spinner /> Checking rows…
              </p>
            )}
            {error && <div className="invalid-feedback block mt-3">{error}</div>}
          </div>
        </div>
        <div className="card-x lg:col-span-5">
          <div className="card-x-head">
            <h5>Template</h5>
            <button type="button" className="btn btn-light-navy btn-sm" disabled={busy === "template"} onClick={() => void run("template", () => download("/api/admin/questions/template").catch((e) => toast.error("Download failed", e.message)))}>
              {busy === "template" ? <Spinner /> : <Download />} Download template
            </button>
          </div>
          <div className="card-x-body">
            <dl className="kv">
              {COLUMNS.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {report && file && (
        <div className="card-x">
          <div className="card-x-head">
            <h5>Rows found</h5>
            <div className="toolbar">
              <Pill tone="green">{done ? `${report.added} imported` : `${report.valid} ready`}</Pill>
              <Pill tone="rose">{report.skipped.length} with a problem</Pill>
            </div>
          </div>
          <div className="table-wrap max-h-[28rem] overflow-y-auto">
            <table className="table-x">
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Subject</th>
                  <th>Topic</th>
                  <th style={{ width: "38%" }}>Question</th>
                  <th>Answer</th>
                  <th>Marks</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    <td>{r.subject}</td>
                    <td>{r.topic}</td>
                    <td>
                      {r.question}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {r.imageUrl && <img src={r.imageUrl} alt="" className="mt-2 max-h-16 rounded border border-line" />}
                    </td>
                    <td>{r.answer}</td>
                    <td className="whitespace-nowrap">{r.marks}</td>
                    <td>{r.problem ? <span className="text-rose text-sm">{r.problem}</span> : <Pill tone="green">OK</Pill>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-x-body border-t border-line flex flex-wrap justify-between items-center gap-3">
            <span className="text-sm text-ink-3">Rows with a problem are skipped. Correct them in the file and import it again.</span>
            {done ? (
              <Link className="btn btn-navy" href="/admin/questions">
                Open Question Bank
              </Link>
            ) : (
              <button type="button" className="btn btn-gold" disabled={!report.valid || busy === "import"} onClick={() => void send(file, false)}>
                {busy === "import" && <Spinner />} Import {report.valid} question{report.valid === 1 ? "" : "s"}
              </button>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
