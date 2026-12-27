"use client";

import { Check, Copy, Download, FileUp, ImageUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { DropZone, fileSize } from "@/components/library";
import { useSubmit } from "@/components/password-form";
import { useConfirm, useToast } from "@/components/providers";
import type { LibraryImage } from "@/components/questions/question-form";
import { Async, EmptyState, Modal, PageHead, SearchBox, Spinner } from "@/components/ui";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";

export default function QuestionImagesView() {
  const state = useApi<LibraryImage[]>("/api/admin/question-images");
  const toast = useToast();
  const confirm = useConfirm();
  const { saving, submit } = useSubmit();
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState("");
  const [viewing, setViewing] = useState<LibraryImage | null>(null);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    const body = new FormData();
    for (const f of files) body.append("file", f);
    try {
      const r = await http.post<{ added: string[]; skipped: { name: string; reason: string }[] }>("/api/admin/question-images", body);
      if (r.added.length) toast.success(`${r.added.length} image${r.added.length > 1 ? "s" : ""} uploaded`, "Copy the path and paste it in your Excel sheet.");
      for (const s of r.skipped) toast.error(s.name, s.reason);
      setQ("");
      void state.reload();
    } catch (e) {
      toast.error("Upload failed", (e as Error).message);
    }
  };

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      toast.error("The browser did not allow copying", "Select the path and press Ctrl + C.");
    }
  };

  const remove = async (image: LibraryImage) => {
    const used = image.usedIn ? ` It is used in ${image.usedIn} question(s), which will show without the image.` : "";
    const ok = await confirm({ title: "Delete this image?", message: `${image.name} will be deleted.${used}`, confirmText: "Delete", tone: "rose" });
    if (!ok) return;
    const r = await submit(() => http.del(`/api/admin/question-images/${image.id}`), "Image deleted");
    if (r !== null) void state.reload();
  };

  return (
    <AppShell panel="admin" title="Question Images" crumb="Question Bank">
      <PageHead
        title="Question images"
        sub="Upload an image, copy its path, and paste the path in the question_image column of your sheet."
        actions={
          <Link className="btn btn-navy" href="/admin/questions/import">
            <FileUp /> Import questions
          </Link>
        }
      />
      <div className="card-x mb-6">
        <div className="card-x-body">
          <DropZone accept="image/png,image/jpeg,image/webp,image/gif" onFiles={(f) => void upload(f)} icon={ImageUp} title="Drop images here or click to choose" hint="PNG, JPG, WEBP or GIF. Each image up to 5 MB." />
        </div>
      </div>
      <Async state={state}>
        {(images) => {
          const rows = images.filter((x) => x.name.toLowerCase().includes(q.trim().toLowerCase()));
          return (
            <div className="card-x">
              <div className="card-x-head">
                <SearchBox value={q} onChange={setQ} placeholder="Search an image" />
                <button type="button" className="btn btn-light-navy btn-sm" disabled={!rows.length} onClick={() => void copy(rows.map((x) => x.path).join("\r\n"), "all")}>
                  {copied === "all" ? <Check /> : <Copy />} Copy all paths
                </button>
              </div>
              {!rows.length ? (
                <EmptyState icon={ImageUp} title="No image here" />
              ) : (
                <div className="table-wrap">
                  <table className="table-x">
                    <thead>
                      <tr>
                        <th>Image</th>
                        <th>Path for Excel</th>
                        <th>Used in</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((x) => (
                        <tr key={x.id}>
                          <td>
                            <div className="flex items-center gap-3">
                              <button type="button" className="q-thumb" aria-label={`View ${x.name}`} onClick={() => setViewing(x)}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={x.url} alt="" />
                              </button>
                              <div>
                                <b className="block text-ink">{x.name}</b>
                                <small className="text-ink-3">{fileSize(x.size)}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="flex items-center gap-2">
                              <code className="img-path">{x.path}</code>
                              <button type="button" className="btn btn-gold btn-sm" onClick={() => void copy(x.path, x.path)}>
                                {copied === x.path ? <Check /> : <Copy />} {copied === x.path ? "Copied" : "Copy path"}
                              </button>
                            </div>
                          </td>
                          <td className="whitespace-nowrap">{x.usedIn ? `${x.usedIn} question${x.usedIn > 1 ? "s" : ""}` : <span className="text-ink-3">Not used</span>}</td>
                          <td>
                            <div className="flex gap-1 justify-end">
                              <a className="btn btn-ghost btn-icon btn-sm" title="Download" href={x.url} download={x.name}>
                                <Download />
                              </a>
                              <button type="button" className="btn btn-ghost btn-icon btn-sm text-rose" title="Delete" disabled={saving} onClick={() => void remove(x)}>
                                {saving ? <Spinner /> : <Trash2 />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        }}
      </Async>
      {viewing && (
        <Modal
          open
          onClose={() => setViewing(null)}
          size="lg"
          title={viewing.name}
          footer={
            <button type="button" className="btn btn-gold" onClick={() => void copy(viewing.path, viewing.path)}>
              {copied === viewing.path ? <Check /> : <Copy />} Copy path
            </button>
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={viewing.url} alt={viewing.name} className="q-img mx-auto" />
        </Modal>
      )}
    </AppShell>
  );
}
