import { api, intParam } from "@/lib/api";
import { getScorecard } from "@/services/result.service";

/** GET ?download=1 counts a download (student's own scorecard). */
export const GET = api<{ id: string }>(
  async ({ params, user, req }) => getScorecard(intParam(params.id), user!, req.nextUrl.searchParams.get("download") === "1"),
  { auth: "user" }
);
