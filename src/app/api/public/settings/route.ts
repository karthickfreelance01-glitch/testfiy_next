import { api } from "@/lib/api";
import { publicSettings } from "@/services/public.service";

/** Institution name, contact and logo for headers/footers. */
export const GET = api(async () => publicSettings(), { auth: "public" });
