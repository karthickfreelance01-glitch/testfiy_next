import { api } from "@/lib/api";
import { homeData } from "@/services/public.service";

export const GET = api(async () => homeData(), { auth: "public" });
