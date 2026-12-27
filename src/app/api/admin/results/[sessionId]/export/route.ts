import { api, intParam } from "@/lib/api";
import { csvResponse } from "@/lib/csv";
import { exportSessionResults } from "@/services/result.service";

export const GET = api<{ sessionId: string }>(
  async ({ params }) => {
    const rows = await exportSessionResults(intParam(params.sessionId));
    return csvResponse(
      `results-session-${params.sessionId}.csv`,
      ["Batch rank", "Overall rank", "Reg. No.", "Roll No.", "Name", "Category", "Category rank", "Physics", "Chemistry", "Biology", "Attempted", "Correct", "Incorrect", "Total", "Max", "Percentage", "Percentile", "Status", "Scorecard No."],
      rows.map((r) => [r.batchRank, r.overallRank, r.student?.regNo, r.rollNo, r.student?.name, r.category, r.categoryRank, r.physics, r.chemistry, r.biology, r.attempted, r.correct, r.incorrect, r.totalScore, r.maxScore, r.percentage, r.percentile, r.qualified ? "Qualified" : "Not qualified", r.scorecardNo])
    );
  },
  { auth: "admin", permission: "results.manage" }
);
