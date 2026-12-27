import { z } from "zod";
import { api, parseQuery } from "@/lib/api";
import { listRegistrations } from "@/services/student.service";

export const GET = api(
  async ({ req }) => {
    const { filter, q } = parseQuery(req, z.object({ filter: z.enum(["", "pending", "paid", "failed", "refunded"]).default(""), q: z.string().max(120).default("") }));
    return listRegistrations(filter, q);
  },
  { auth: "admin", permission: "registrations.manage" }
);
