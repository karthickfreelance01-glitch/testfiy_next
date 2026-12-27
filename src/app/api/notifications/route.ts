import { api } from "@/lib/api";
import { listForUser } from "@/services/notification.service";

export const GET = api(
  async ({ user, req }) => {
    const limit = Math.min(200, Number(req.nextUrl.searchParams.get("limit")) || 50);
    const { items, unread } = await listForUser(user!.id, limit);
    return {
      unread,
      items: items.map((n) => ({ id: n.id, type: n.type, title: n.title, message: n.message, icon: n.icon, tone: n.tone, link: n.link, readAt: n.readAt, createdAt: n.createdAt })),
    };
  },
  { auth: "user" }
);
