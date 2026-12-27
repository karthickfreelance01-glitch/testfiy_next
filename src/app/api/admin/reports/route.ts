import { z } from "zod";
import { api, parseQuery } from "@/lib/api";
import { reportCharts } from "@/services/report.service";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional();

export const GET = api(
  async ({ req }) => {
    const { from, to } = parseQuery(req, z.object({ from: date, to: date }));
    return reportCharts(from, to);
  },
  { auth: "admin", permission: "reports.view" }
);
