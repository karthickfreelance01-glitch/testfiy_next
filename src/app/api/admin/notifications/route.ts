import { api, parseBody } from "@/lib/api";
import { audienceCounts, sendNotification } from "@/services/communication.service";
import { sendNotificationSchema } from "@/validations/admin";

export const GET = api(async () => audienceCounts(), { auth: "admin", permission: "notifications.send" });

export const POST = api(
  async ({ req, user, ip }) => sendNotification(user!, await parseBody(req, sendNotificationSchema), ip),
  { auth: "admin", permission: "notifications.send" }
);
