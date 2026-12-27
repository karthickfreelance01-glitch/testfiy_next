import { z } from "zod";
import { api, parseBody } from "@/lib/api";
import { markAllRead, markRead } from "@/services/notification.service";

/** { id } marks one notification read; {} marks all. */
export const POST = api(
  async ({ req, user }) => {
    const { id } = await parseBody(req, z.object({ id: z.number().int().positive().optional() }));
    if (id) await markRead(user!.id, id);
    else await markAllRead(user!.id);
    return { ok: true };
  },
  { auth: "user" }
);
