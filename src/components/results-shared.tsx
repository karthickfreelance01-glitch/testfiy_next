"use client";

import Link from "next/link";
import { Select, UserCell } from "@/components/ui";
import { addedColumns, addedScore, type AddedScore } from "@/lib/subjects";

/** Pieces shared by the Result Calculation and Publish Results pages. */

export interface ResultSession {
  id: number;
  examTitle: string;
  examCode: string;
  batchName: string;
  batchCode: string;
  resultStatus: string;
}

export interface ResultRow {
  id: number;
  student: { regNo: string; name: string; avatarColor: string | null } | null;
  totalScore: number;
  maxScore: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  physics: number | null;
  chemistry: number | null;
  biology: number | null;
  addedScores: AddedScore[];
  batchRank: number | null;
}

export interface ResultMeta {
  stats: { evaluated: number; highest: number; average: number; qualified: number };
  session: { resultStatus: string; examTitle: string; batchName: string; requireApproval: boolean; evaluatedAt: string | null };
}

export const RESULT_STAGE: Record<string, string> = { not_ready: "Not calculated", pending: "Awaiting review", approved: "Approved", published: "Published" };

export function ResultSessionSelect({ sessions, value, onChange }: { sessions: ResultSession[]; value: number; onChange: (id: number) => void }) {
  return (
    <Select aria-label="Examination and batch" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {sessions.map((s) => (
        <option key={s.id} value={s.id}>
          {s.examTitle} · {s.batchName}
        </option>
      ))}
    </Select>
  );
}

export function MarksTable({ rows, sessionId }: { rows: ResultRow[]; sessionId: number }) {
  return (
    <div className="table-wrap">
      <table className="table-x">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Student</th>
            <th className="!text-center">Physics</th>
            <th className="!text-center">Chemistry</th>
            <th className="!text-center">Biology</th>
            {addedColumns(rows).map((s) => (
              <th key={s.code} className="!text-center">{s.name}</th>
            ))}
            <th className="!text-center">Correct</th>
            <th className="!text-center">Incorrect</th>
            <th className="!text-center">Total</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <span className={`pill ${r.batchRank && r.batchRank <= 3 ? "pill-gold" : "pill-gray"}`}>#{r.batchRank ?? "—"}</span>
              </td>
              <td>
                <UserCell name={r.student?.name ?? ""} sub={r.student?.regNo} color={r.student?.avatarColor} />
              </td>
              <td className="text-center">{r.physics ?? "—"}</td>
              <td className="text-center">{r.chemistry ?? "—"}</td>
              <td className="text-center">{r.biology ?? "—"}</td>
              {addedColumns(rows).map((s) => (
                <td key={s.code} className="text-center">{addedScore(r, s.code) ?? "—"}</td>
              ))}
              <td className="text-center text-green">{r.correct}</td>
              <td className="text-center text-rose">{r.incorrect}</td>
              <td className="text-center font-bold">
                {r.totalScore}
                <small className="text-ink-3 font-normal">/{r.maxScore}</small>
              </td>
              <td className="text-end">
                <Link className="btn btn-ghost btn-sm" href={`/admin/results/answers?session=${sessionId}&result=${r.id}`}>
                  Answers
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
