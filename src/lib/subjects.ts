/** Helpers shared by server and client for the four NEET subjects and any an administrator adds. */

/** The subjects every installation starts with. Added subjects are opt-in for examinations. */
export const CORE_SUBJECT_CODES = ["PHY", "CHE", "BOT", "ZOO"];
export const isCoreSubject = (code: string) => CORE_SUBJECT_CODES.includes(code);

/** A subject-score key that is neither one of the four nor the derived Biology total. */
export const isAddedSubject = (code: string) => code !== "BIO" && !isCoreSubject(code);

export interface AddedScore {
  code: string;
  name: string;
  score: number | null;
}

type WithAdded = { addedScores: AddedScore[] };

/** The added subjects present in a set of results, for extra table columns. */
export function addedColumns(rows: WithAdded[]): { code: string; name: string }[] {
  return [...new Map(rows.flatMap((r) => r.addedScores).map((s) => [s.code, s.name]))].map(([code, name]) => ({ code, name }));
}

export const addedScore = (row: WithAdded, code: string) => row.addedScores.find((s) => s.code === code)?.score ?? null;
