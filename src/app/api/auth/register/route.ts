import { api, formFile, parseForm } from "@/lib/api";
import { register, toSessionUser, withSession } from "@/services/auth.service";
import { registerSchema } from "@/validations/auth";

/** Multipart: "data" (JSON fields) + optional "photo" (JPG/PNG ≤ 200 KB). */
export const POST = api(
  async ({ req, ip }) => {
    const { data, form } = await parseForm(req, registerSchema);
    const result = await register(data, formFile(form, "photo"), ip);
    return withSession({ user: toSessionUser(result.user), regNo: result.regNo, redirect: "/payment" }, result.user, true);
  },
  { auth: "public" }
);
