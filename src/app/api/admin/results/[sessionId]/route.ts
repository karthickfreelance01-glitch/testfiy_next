import { api, intParam, paginated, parseQuery } from "@/lib/api";
import { listSessionResults } from "@/services/result.service";
import { listQuerySchema } from "@/validations/admin";

export const GET = api<{ sessionId: string }>(
  async ({ params, req }) => {
    const q = parseQuery(req, listQuerySchema);
    const { rows, total, stats, session } = await listSessionResults(intParam(params.sessionId), q);
    return paginated(rows, total, q.page, q.pageSize, { stats, session });
  },
  { auth: "admin", permission: "results.manage" }
);
