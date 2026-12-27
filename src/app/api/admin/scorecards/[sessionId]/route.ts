import { z } from "zod";
import { api, intParam, parseBody } from "@/lib/api";
import { emailScorecard, generateScorecards, listScorecards } from "@/services/result.service";

type P = { sessionId: string };

export const GET = api<P>(
  async ({ params, req }) => listScorecards(intParam(params.sessionId), req.nextUrl.searchParams.get("q") ?? ""),
  { auth: "admin", permission: "scorecards.manage" }
);

/** { action: "generate", resultId? } (bulk when no resultId) | { action: "email", resultId } */
export const POST = api<P>(
  async ({ params, req, user, ip }) => {
    const body = await parseBody(req, z.object({ action: z.enum(["generate", "email"]), resultId: z.number().int().positive().optional() }));
    if (body.action === "email") {
      if (!body.resultId) return { ok: false };
      await emailScorecard(user!, body.resultId, ip);
      return { ok: true };
    }
    return generateScorecards(user!, intParam(params.sessionId), body.resultId ?? null, ip);
  },
  { auth: "admin", permission: "scorecards.manage" }
);
