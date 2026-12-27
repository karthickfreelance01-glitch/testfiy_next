"use client";

import { ArrowLeft, Download, Printer, QrCode, Stethoscope, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { useApi } from "@/hooks/use-api";
import { http } from "@/lib/client";
import { fmtDate, fmtDob } from "@/lib/format";
import { useAuth } from "@/components/providers";
import { Async } from "@/components/ui";

interface Scorecard {
  id: number;
  scorecardNo: string | null;
  rollNo: string | null;
  verifyHash: string | null;
  verifyUrl: string;
  category: string | null;
  totalScore: number;
  maxScore: number;
  percentage: number | null;
  percentile: number | null;
  overallRank: number | null;
  overallTotal: number | null;
  batchRank: number | null;
  batchTotal: number | null;
  categoryRank: number | null;
  qualified: boolean;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracy: number | null;
  exam: { code: string; title: string; positiveMarks: number; negativeMarks: number };
  batch: { code: string; name: string };
  candidate: { name: string; regNo: string; dob: string | null; gender: string | null; category: string | null; nationality: string | null; fatherName: string | null; motherName: string | null; photoUrl: string | null };
  examDate: string | null;
  declaredOn: string | null;
  issuedOn: string | null;
  published: boolean;
  performance: { code: string; name: string; score: number | null; max: number; percentage: number | null; percentile: number | null }[];
  analysis: { code: string; name: string; questions: number | null; attempted: number | null; correct: number | null; incorrect: number | null; unattempted: number | null; accuracy: number | null }[];
  totalInWords: string;
  percentileInWords: string | null;
  institution: { name: string; shortName: string; address: string; email: string; logoPath: string | null };
  template: { signatoryTitle: string; signatoryName: string; showPercentile: boolean; showCategoryRank: boolean; watermark: string; logoPath: string | null; signaturePath: string | null };
}

const dotted = (d: string | null) => (d ? fmtDate(d) : "—");
const yearSpan = (d: string | null) => {
  const y = d ? new Date(d).getFullYear() : new Date().getFullYear();
  return `${y} – ${String(y + 1).slice(2)}`;
};
const sum = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);

export default function ScorecardView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const state = useApi<Scorecard>(`/api/scorecards/${id}`);
  const [qr, setQr] = useState<string | null>(null);
  const sc = state.data;

  useEffect(() => {
    if (!sc?.verifyUrl) return;
    QRCode.toDataURL(sc.verifyUrl, { width: 220, margin: 1, errorCorrectionLevel: "M", color: { dark: "#05152B", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [sc?.verifyUrl]);

  const download = async () => {
    if (user?.role === "student") await http.get(`/api/scorecards/${id}?download=1`).catch(() => {});
    window.print();
  };
  const back = user?.role === "student" ? "/student/results" : "/admin/scorecards";

  return (
    <div className="sc-page">
      <div className="sc-actions no-print">
        <div className="flex items-center gap-4">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => (window.history.length > 1 ? router.back() : router.push(back))}>
            <ArrowLeft /> Back
          </button>
          <div>
            <b className="font-head">Scorecard preview</b>
            <div className="text-sm text-ink-3">{sc ? `${sc.exam.title} · ${sc.batch.name}` : "Loading…"}</div>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {sc?.scorecardNo && (
            <Link href={`/verify?sc=${encodeURIComponent(sc.scorecardNo)}`} className="btn btn-ghost btn-sm">
              <QrCode /> Verify
            </Link>
          )}
          <button type="button" className="btn btn-light-navy btn-sm" onClick={() => window.print()}>
            <Printer /> Print scorecard
          </button>
          <button type="button" className="btn btn-navy btn-sm" onClick={() => void download()} title="Choose 'Save as PDF' in the print dialog">
            <Download /> Download PDF
          </button>
        </div>
      </div>

      <Async state={state}>
        {(s) => {
          const t = s.template;
          const logo = t.logoPath ?? s.institution.logoPath;
          return (
            <>
              {!s.published && (
                <div className="alert alert-warn max-w-[210mm] mx-auto mt-4 no-print">
                  <TriangleAlert /> Admin preview — this result has not been published to the candidate yet.
                </div>
              )}
              <div className="a4" style={{ ["--wm" as string]: `"${t.watermark || "MODEL EXAMINATION"}"` }}>
                <div className="sc-head">
                  <div className="sc-logo">
                    <span className="brand-mark">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {logo ? <img src={`/api/files/${logo}`} alt="" /> : <Stethoscope />}
                    </span>
                    <div className="nm">
                      {s.institution.name}
                      <small>Examination Cell</small>
                    </div>
                  </div>
                  <div className="sc-title">
                    <h1>NEET MODEL EXAMINATION</h1>
                    <div className="yr">{yearSpan(s.examDate)}</div>
                    <div className="sub">Score Card</div>
                    <span className="tag">{s.exam.title.toUpperCase()} · INSTITUTIONAL DOCUMENT</span>
                  </div>
                  <div className="sc-right">
                    Scorecard No.
                    <br />
                    <b>{s.scorecardNo ?? "—"}</b>
                    <br />
                    <span style={{ fontSize: "7.5pt" }}>Issued: {dotted(s.issuedOn)}</span>
                  </div>
                </div>

                <table className="sc-table">
                  <tbody>
                    <tr>
                      <td className="l">Roll Number</td>
                      <td className="v">{s.rollNo ?? "—"}</td>
                      <td className="l">Application Number</td>
                      <td className="v">{s.candidate.regNo}</td>
                      <td rowSpan={6} style={{ width: "34mm", textAlign: "center" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {qr ? <img src={qr} alt="Verification QR code" className="sc-qr" /> : <div className="sc-qr grid place-items-center text-xs">QR</div>}
                      </td>
                      <td rowSpan={6} style={{ width: "34mm", textAlign: "center" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {s.candidate.photoUrl ? <img src={s.candidate.photoUrl} alt="Candidate" className="sc-photo" /> : <div className="sc-photo text-xs">PHOTO</div>}
                      </td>
                    </tr>
                    <tr>
                      <td className="l">Candidate&apos;s Name</td>
                      <td className="v" colSpan={3}>
                        <b>{s.candidate.name.toUpperCase()}</b>
                      </td>
                    </tr>
                    <tr>
                      <td className="l">Mother&apos;s Name</td>
                      <td className="v">{(s.candidate.motherName ?? "—").toUpperCase()}</td>
                      <td className="l">Date of Birth (DD/MM/YYYY)</td>
                      <td className="v">{fmtDob(s.candidate.dob)}</td>
                    </tr>
                    <tr>
                      <td className="l">Father&apos;s Name</td>
                      <td className="v">{(s.candidate.fatherName ?? "—").toUpperCase()}</td>
                      <td className="l">Gender</td>
                      <td className="v">{s.candidate.gender ?? "—"}</td>
                    </tr>
                    <tr>
                      <td className="l">Category</td>
                      <td className="v">{s.candidate.category ?? s.category ?? "—"}</td>
                      <td className="l">Nationality</td>
                      <td className="v">{s.candidate.nationality ?? "Indian"}</td>
                    </tr>
                    <tr>
                      <td className="l">Batch Name</td>
                      <td className="v">
                        {s.batch.name} ({s.batch.code})
                      </td>
                      <td className="l">Examination Centre</td>
                      <td className="v">Online — Live Proctored Session</td>
                    </tr>
                  </tbody>
                </table>
                {s.verifyHash && <div className="sc-hash">VERIFY: {s.verifyHash.toUpperCase()}</div>}

                <table className="sc-table">
                  <tbody>
                    <tr>
                      <td className="h" colSpan={t.showPercentile ? 5 : 4}>
                        Subject-wise Performance
                      </td>
                    </tr>
                    <tr className="sh">
                      <td>Subject</td>
                      <td className="text-center">Marks Obtained</td>
                      <td className="text-center">Maximum Marks</td>
                      <td className="text-center">Percentage</td>
                      {t.showPercentile && <td className="text-center">Percentile</td>}
                    </tr>
                    {s.performance.map((p) => (
                      <tr key={p.code}>
                        <td className="l">{p.name}</td>
                        <td className="text-center">
                          <b>{p.score ?? "—"}</b>
                        </td>
                        <td className="text-center">{p.max}</td>
                        <td className="text-center">{p.percentage !== null ? `${p.percentage.toFixed(2)}%` : "—"}</td>
                        {t.showPercentile && <td className="text-center">{p.percentile !== null ? Number(p.percentile).toFixed(7) : "—"}</td>}
                      </tr>
                    ))}
                    <tr>
                      <td className="l">Overall Performance (Based on total marks obtained)</td>
                      <td className="text-center">
                        <b>{s.totalScore}</b>
                      </td>
                      <td className="text-center">{s.maxScore}</td>
                      <td className="text-center">
                        <b>{s.percentage !== null ? `${s.percentage.toFixed(2)}%` : "—"}</b>
                      </td>
                      {t.showPercentile && (
                        <td className="text-center">
                          <b>{s.percentile !== null ? s.percentile.toFixed(7) : "—"}</b>
                        </td>
                      )}
                    </tr>
                    {t.showPercentile && s.percentileInWords && (
                      <tr>
                        <td className="l">Overall Percentile in words</td>
                        <td className="v" colSpan={4}>
                          {s.percentileInWords}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>

                <table className="sc-table">
                  <tbody>
                    <tr>
                      <td className="l" style={{ width: "38%" }}>
                        Total marks obtained (out of {s.maxScore})
                      </td>
                      <td className="v" colSpan={5}>
                        <b style={{ fontSize: "11pt" }}>{s.totalScore}</b>
                      </td>
                    </tr>
                    <tr>
                      <td className="l">Total marks obtained (out of {s.maxScore}) in words</td>
                      <td className="v" colSpan={5}>
                        {s.totalInWords}
                      </td>
                    </tr>
                    <tr className="sh">
                      <td>Examination Rank (Overall)</td>
                      <td>Batch</td>
                      <td>Batch Rank</td>
                      <td>Category</td>
                      <td>{t.showCategoryRank ? "Category Rank" : ""}</td>
                      <td>Result Status</td>
                    </tr>
                    <tr>
                      <td>
                        <b>{s.overallRank ?? "—"}</b> {s.overallTotal ? <span style={{ fontSize: "8pt", color: "#555" }}>of {s.overallTotal}</span> : null}
                      </td>
                      <td>{s.batch.code}</td>
                      <td>
                        <b>{s.batchRank ?? "—"}</b> {s.batchTotal ? <span style={{ fontSize: "8pt", color: "#555" }}>of {s.batchTotal}</span> : null}
                      </td>
                      <td>{s.category ?? "—"}</td>
                      <td>{t.showCategoryRank ? <b>{s.categoryRank ?? "—"}</b> : null}</td>
                      <td className={s.qualified ? "res-pass" : "res-fail"}>{s.qualified ? "QUALIFIED" : "NOT QUALIFIED"}</td>
                    </tr>
                  </tbody>
                </table>

                {s.analysis.length > 0 && (
                  <table className="sc-table">
                    <tbody>
                      <tr>
                        <td className="h" colSpan={7}>
                          Answer Analysis
                        </td>
                      </tr>
                      <tr className="sh">
                        <td>Subject</td>
                        <td className="text-center">Questions</td>
                        <td className="text-center">Attempted</td>
                        <td className="text-center">Correct (+{s.exam.positiveMarks})</td>
                        <td className="text-center">Incorrect (−{s.exam.negativeMarks})</td>
                        <td className="text-center">Unattempted</td>
                        <td className="text-center">Accuracy</td>
                      </tr>
                      {s.analysis.map((a) => (
                        <tr key={a.code}>
                          <td className="l">{a.name}</td>
                          <td className="text-center">{a.questions ?? "—"}</td>
                          <td className="text-center">{a.attempted ?? "—"}</td>
                          <td className="text-center">{a.correct ?? "—"}</td>
                          <td className="text-center">{a.incorrect ?? "—"}</td>
                          <td className="text-center">{a.unattempted ?? "—"}</td>
                          <td className="text-center">{a.accuracy !== null ? `${a.accuracy.toFixed(1)}%` : "—"}</td>
                        </tr>
                      ))}
                      <tr>
                        <td className="l">Total</td>
                        <td className="text-center">
                          <b>{sum(s.analysis.map((a) => a.questions)) || "—"}</b>
                        </td>
                        <td className="text-center">
                          <b>{s.attempted}</b>
                        </td>
                        <td className="text-center">
                          <b>{s.correct}</b>
                        </td>
                        <td className="text-center">
                          <b>{s.incorrect}</b>
                        </td>
                        <td className="text-center">
                          <b>{s.unattempted}</b>
                        </td>
                        <td className="text-center">
                          <b>{s.accuracy !== null ? `${s.accuracy.toFixed(1)}%` : "—"}</b>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                )}

                <div className="sc-sign">
                  <div className="dt">
                    DATE OF EXAMINATION: {s.examDate ? fmtDate(s.examDate) : "—"}
                    <br />
                    DATE OF DECLARATION OF RESULT: {dotted(s.declaredOn)}
                  </div>
                  <div className="sg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {t.signaturePath ? <img src={`/api/files/${t.signaturePath}`} alt="Signature" /> : <div className="line">{t.signatoryName}</div>}
                    {t.signatoryTitle}
                    <br />
                    <span style={{ fontWeight: 500, fontSize: "8pt" }}>{s.institution.name}</span>
                  </div>
                </div>

                <div className="sc-info">
                  <h6>IMPORTANT INFORMATION:</h6>
                  <ol>
                    <li>
                      This scorecard is issued by {s.institution.name} for its <b>NEET Model Examination</b> series. It is an institutional practice document. It is <b>not</b> an official NEET (UG) scorecard and is not issued by or connected with the National Testing Agency (NTA) or the National Medical Commission.
                    </li>
                    <li>Candidate details are printed as entered by the candidate at registration. To correct them, contact the examination cell within 7 days of the result.</li>
                    <li>
                      Marks are calculated automatically: +{s.exam.positiveMarks} for each correct answer, −{s.exam.negativeMarks} for each incorrect answer, and 0 for each unattempted question.
                    </li>
                    <li>The Examination Rank is the rank among all candidates in this model examination across all batches. The Batch Rank is the rank within the candidate&apos;s batch.</li>
                    <li>Percentiles are calculated from the scores of all candidates in this model examination. They are given for self-assessment only.</li>
                    <li>When candidates have equal total marks, the tie is broken by marks in Biology, then Chemistry, then fewer incorrect answers, then age.</li>
                    <li>To check that this scorecard is genuine, scan the QR code or enter the scorecard number at the verification page on the institution&apos;s website.</li>
                    <li>Tampering with this scorecard or misrepresenting it as an official NEET (UG) scorecard is prohibited.</li>
                  </ol>
                </div>

                <div className="sc-foot">
                  <span>
                    {s.institution.name} · {s.institution.address} · {s.institution.email}
                  </span>
                  <span>System-generated scorecard · Page 1 of 1</span>
                </div>
              </div>
            </>
          );
        }}
      </Async>
    </div>
  );
}
