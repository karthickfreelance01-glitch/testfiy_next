import { api } from "@/lib/api";
import { listTemplates } from "@/services/communication.service";

export const GET = api(async () => listTemplates(), { auth: "admin", permission: "emails.manage" });
