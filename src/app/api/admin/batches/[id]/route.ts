import { api, intParam, parseBody } from "@/lib/api";
import { deleteBatch, getBatch, saveBatch } from "@/services/exam.service";
import { batchSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getBatch(intParam(params.id)), { auth: "admin", permission: "batches.manage" });

export const PUT = api<P>(
  async ({ params, req, user, ip }) => saveBatch(user!, await parseBody(req, batchSchema), intParam(params.id), ip),
  { auth: "admin", permission: "batches.manage" }
);

export const DELETE = api<P>(
  async ({ params, user, ip }) => {
    await deleteBatch(user!, intParam(params.id), ip);
    return { deleted: true };
  },
  { auth: "admin", permission: "batches.manage" }
);
