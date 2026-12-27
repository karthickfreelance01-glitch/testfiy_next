"use client";

import { Download, ExternalLink, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Modal } from "@/components/ui";

/** Shared pieces of the question PDF and question image screens. */

export interface Pdf {
  id: number;
  title: string;
  subject: string;
  size: number;
  isVisible: boolean;
  url: string;
  createdAt: string;
}

export const PDF_TONE: Record<string, string> = { Physics: "ico-navy", Chemistry: "ico-gold", Biology: "ico-green", "All subjects": "ico-violet" };

export const fileSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Drop area that accepts several files at once. */
export function DropZone({ accept, onFiles, icon: Icon, title, hint }: { accept: string; onFiles: (files: File[]) => void; icon: LucideIcon; title: ReactNode; hint: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  return (
    <div
      className={`upload-box !py-8 ${drag ? "drag" : ""}`}
      role="button"
      tabIndex={0}
      onClick={() => ref.current?.click()}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        onFiles([...e.dataTransfer.files]);
      }}
    >
      <Icon className="mx-auto w-9 h-9 text-gold" />
      <div className="font-semibold text-navy-800 mt-2">{title}</div>
      <div className="text-ink-3 text-xs mt-1">{hint}</div>
      <input
        ref={ref}
        type="file"
        hidden
        multiple
        accept={accept}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function downloadPdf(pdf: Pdf) {
  const a = document.createElement("a");
  a.href = `${pdf.url}?download=1`;
  a.click();
}

/** Small screens open the PDF in their own viewer; larger ones preview it on the page. */
export function openPdf(pdf: Pdf, preview: (p: Pdf) => void) {
  if (window.innerWidth < 992) window.open(pdf.url, "_blank", "noopener");
  else preview(pdf);
}

export function PdfViewer({ pdf, onClose }: { pdf: Pdf; onClose: () => void }) {
  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={pdf.title}
      footer={
        <>
          <a className="btn btn-ghost" href={pdf.url} target="_blank" rel="noopener">
            <ExternalLink /> Open in a new tab
          </a>
          <button type="button" className="btn btn-gold" onClick={() => downloadPdf(pdf)}>
            <Download /> Download
          </button>
        </>
      }
    >
      <iframe src={pdf.url} title={pdf.title} className="pdf-frame" />
    </Modal>
  );
}
