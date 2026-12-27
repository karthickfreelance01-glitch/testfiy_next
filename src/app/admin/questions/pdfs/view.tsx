"use client";

import { Download, Eye, FileText, FileUp, Pencil, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { downloadPdf, DropZone, fileSize, openPdf, PDF_TONE, PdfViewer, type Pdf } from "@/components/library";
import { useSubmit } from "@/components/password-form";
import { useConfirm, useToast } from "@/components/providers";
import { Async, EmptyState, Field, Input, Modal, PageHead, SearchBox, Select, Spinner, Switch } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { fmtDate } from "@/lib/format";

const SUBJECTS = ["Physics", "Chemistry", "Biology", "All subjects"];
const guess = (n: string) => (/physics/i.test(n) ? "Physics" : /chemistry/i.test(n) ? "Chemistry" : /biology|botany|zoology/i.test(n) ? "Biology" : "All subjects");

interface Queued {
  file: File;
  title: string;
  subject: string;
}

export default function QuestionPdfsView() {
  const state = useApi<Pdf[]>("/api/admin/question-pdfs");
  const toast = useToast();
  const confirm = useConfirm();
  const { saving, submit } = useSubmit();
  const [queue, setQueue] = useState<Queued[]>([]);
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [viewing, setViewing] = useState<Pdf | null>(null);
  const [editing, setEditing] = useState<Pdf | null>(null);

  const add = (files: File[]) => {
    const next = [...queue];
    for (const file of files) {
      if (!/\.pdf$/i.test(file.name)) toast.error("Not a PDF", file.name);
      else if (file.size > 20 * 1024 * 1024) toast.error("Larger than 20 MB", file.name);
      else if (!next.some((x) => x.file.name === file.name && x.file.size === file.size)) {
        const title = file.name.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").trim();
        next.push({ file, title, subject: guess(title) });
      }
    }
    setQueue(next);
  };
  const change = (i: number, patch: Partial<Queued>) => setQueue((list) => list.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  const upload = async () => {
    if (queue.some((x) => !x.title.trim())) return toast.error("Give every PDF a name.");
    const body = new FormData();
    for (const x of queue) {
      body.append("file", x.file);
      body.append("title", x.title.trim());
      body.append("subject", x.subject);
    }
    const r = await submit(() => http.post("/api/admin/question-pdfs", body), "Uploaded. Students can see it in Question Bank.");
    if (r !== null) {
      setQueue([]);
      void state.reload();
    }
  };

  const setVisible = async (pdf: Pdf, isVisible: boolean) => {
    const r = await submit(() => http.patch(`/api/admin/question-pdfs/${pdf.id}`, { isVisible }), isVisible ? "Students can see this PDF" : "Hidden from students");
    if (r !== null) void state.reload();
  };

  const remove = async (pdf: Pdf) => {
    const ok = await confirm({ title: "Delete this PDF?", message: `"${pdf.title}" is removed from the Question Bank of every student.`, confirmText: "Delete", tone: "rose" });
    if (!ok) return;
    const r = await submit(() => http.del(`/api/admin/question-pdfs/${pdf.id}`), "PDF deleted");
    if (r !== null) void state.reload();
  };

  return (
    <AppShell panel="admin" title="Question PDFs" crumb="Question Bank">
      <PageHead title="Question PDFs for students" sub="Each PDF you upload shows in every student's Question Bank." />
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="card-x xl:col-span-5">
          <div className="card-x-head">
            <h5>Upload PDFs</h5>
          </div>
          <div className="card-x-body">
            <DropZone accept=".pdf,application/pdf" onFiles={add} icon={FileUp} title="Drop PDF files here or click to choose" hint="You can choose many files together. Each file up to 20 MB." />
            {queue.map((x, i) => (
              <div key={x.file.name + x.file.size} className="border border-line rounded-xl p-3 mt-3">
                <div className="flex justify-between gap-2 text-sm text-ink-3 mb-2">
                  <span className="truncate">
                    {x.file.name}, {fileSize(x.file.size)}
                  </span>
                  <button type="button" aria-label={`Remove ${x.file.name}`} onClick={() => setQueue(queue.filter((_, k) => k !== i))}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid sm:grid-cols-5 gap-2">
                  <Input className="form-control-sm sm:col-span-3" aria-label="Name" maxLength={120} value={x.title} onChange={(e) => change(i, { title: e.target.value })} />
                  <Select className="form-select-sm sm:col-span-2" aria-label="Subject" value={x.subject} onChange={(e) => change(i, { subject: e.target.value })}>
                    {SUBJECTS.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-gold w-full mt-4" disabled={!queue.length || saving} onClick={() => void upload()}>
              {saving && <Spinner />} {queue.length ? `Upload ${queue.length} PDF${queue.length > 1 ? "s" : ""}` : "Upload"}
            </button>
          </div>
        </div>

        <div className="card-x xl:col-span-7">
          <div className="card-x-head">
            <div className="toolbar flex-1">
              <SearchBox value={q} onChange={setQ} placeholder="Search a PDF" />
              <Select className="form-select-sm !w-auto" aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">Every subject</option>
                {SUBJECTS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </div>
          </div>
          <Async state={state}>
            {(pdfs) => {
              const rows = pdfs.filter((p) => (!subject || p.subject === subject) && p.title.toLowerCase().includes(q.trim().toLowerCase()));
              if (!rows.length) return <EmptyState icon={FileText} title="No PDF here" />;
              return (
                <div className="table-wrap">
                  <table className="table-x">
                    <thead>
                      <tr>
                        <th>PDF</th>
                        <th>Subject</th>
                        <th>Students see it</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((p) => (
                        <tr key={p.id} className={p.isVisible ? "" : "opacity-70"}>
                          <td>
                            <div className="flex items-center gap-3">
                              <span className={`pdf-ico ${PDF_TONE[p.subject] ?? "ico-navy"}`}>
                                <FileText />
                              </span>
                              <div>
                                <b className="block text-ink">{p.title}</b>
                                <small className="text-ink-3">
                                  {fileSize(p.size)} · {fmtDate(p.createdAt)}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{p.subject}</td>
                          <td>
                            <Switch checked={p.isVisible} onChange={(v) => void setVisible(p, v)} label={p.isVisible ? "All students" : "Hidden"} />
                          </td>
                          <td>
                            <div className="flex gap-1 justify-end">
                              <button type="button" className="btn btn-ghost btn-icon btn-sm" title="View" onClick={() => openPdf(p, setViewing)}>
                                <Eye />
                              </button>
                              <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Download" onClick={() => downloadPdf(p)}>
                                <Download />
                              </button>
                              <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Edit" onClick={() => setEditing(p)}>
                                <Pencil />
                              </button>
                              <button type="button" className="btn btn-ghost btn-icon btn-sm text-rose" title="Delete" onClick={() => void remove(p)}>
                                <Trash2 />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            }}
          </Async>
        </div>
      </div>
      {viewing && <PdfViewer pdf={viewing} onClose={() => setViewing(null)} />}
      {editing && (
        <EditPdf
          pdf={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void state.reload();
          }}
        />
      )}
    </AppShell>
  );
}

function EditPdf({ pdf, onClose, onSaved }: { pdf: Pdf; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(pdf.title);
  const [subject, setSubject] = useState(pdf.subject);
  const { errors, saving, submit } = useSubmit();
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const r = await submit(() => http.patch(`/api/admin/question-pdfs/${pdf.id}`, { title, subject }), "PDF details saved");
    if (r !== null) onSaved();
  };
  return (
    <Modal
      open
      onClose={onClose}
      title="Edit PDF details"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="pdf-form" className="btn btn-navy" disabled={saving}>
            {saving && <Spinner />} Save
          </button>
        </>
      }
    >
      <form id="pdf-form" onSubmit={(e) => void save(e)} noValidate className="grid gap-4">
        <Field label="Name" required error={errors.title}>
          <Input value={title} maxLength={120} invalid={!!errors.title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Subject">
          <Select value={subject} onChange={(e) => setSubject(e.target.value)}>
            {SUBJECTS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        </Field>
      </form>
    </Modal>
  );
}
