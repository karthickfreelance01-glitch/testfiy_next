import { z } from "zod";
import { api, parseQuery } from "@/lib/api";
import { adminDashboard } from "@/services/dashboard.service";

export const GET = api(
  async ({ req }) => {
    const { range } = parseQuery(req, z.object({ range: z.enum(["month", "week", "year"]).default("month") }));
    return adminDashboard(range);
  },
  { auth: "admin", permission: "dashboard.view" }
);
