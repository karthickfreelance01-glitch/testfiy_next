import { api } from "@/lib/api";
import { getAllSettings } from "@/services/admin.service";

export const GET = api(async () => getAllSettings(), { auth: "admin", permission: "settings.manage" });
