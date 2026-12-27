import { z } from "zod";
import { api, parseQuery } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { verifyScorecard } from "@/services/result.service";

export const GET = api(
  async ({ req, ip }) => {
    rateLimit(`verify:${ip}`, 30, 60_000);
    const { sc } = parseQuery(req, z.object({ sc: z.string().trim().min(5).max(40) }));
    return verifyScorecard(sc);
  },
  { auth: "public" }
);
