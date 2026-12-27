import { api, intParam } from "@/lib/api";
import { getResultAnswers } from "@/services/result.service";

/** ?result=<id> picks the student; without it the top ranked one is returned. */
export const GET = api<{ sessionId: string }>(
  async ({ params, req }) => getResultAnswers(intParam(params.sessionId), Number(req.nextUrl.searchParams.get("result")) || null),
  { auth: "admin", permission: "results.manage" }
);
