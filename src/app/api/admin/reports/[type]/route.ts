import { z } from "zod";
import { api, parseQuery } from "@/lib/api";
import { csvResponse } from "@/lib/csv";
import { REPORT_TYPES, buildReport } from "@/services/report.service";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => v || undefined);

/** ?format=csv downloads (Excel); ?format=json feeds the printable (PDF) view. */
export const GET = api<{ type: string }>(
  async ({ params, req }) => {
    const type = z.enum(REPORT_TYPES).parse(params.type);
    const q = parseQuery(
      req,
      z.object({
        format: z.enum(["csv", "json"]).default("json"),
        from: date,
        to: date,
        sessionId: z.coerce.number().int().positive().optional().catch(undefined),
        examId: z.coerce.number().int().positive().optional().catch(undefined),
      })
    );
    const table = await buildReport(type, q);
    if (q.format === "csv") return csvResponse(`${type}-report-${new Date().toISOString().slice(0, 10)}.csv`, table.headers, table.rows);
    return table;
  },
  { auth: "admin", permission: "reports.view" }
);
