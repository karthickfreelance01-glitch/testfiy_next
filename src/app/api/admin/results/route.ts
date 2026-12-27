import { api } from "@/lib/api";
import { resultSessions } from "@/services/result.service";

/** Ended exam sessions (exam × batch) for the result and scorecard pickers. */
export const GET = api(async () => resultSessions(), { auth: "admin" });
