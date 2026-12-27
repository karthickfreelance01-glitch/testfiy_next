import { z } from "zod";
import { api, parseBody } from "@/lib/api";
import { getOwnProfile, updateContact, updatePersonal } from "@/services/student.service";
import { profileContactSchema, profilePersonalSchema } from "@/validations/student";

export const GET = api(async ({ user }) => getOwnProfile(user!), { auth: "student", allowPending: true });

/** { section: "personal" | "contact", ...fields } */
export const PATCH = api(
  async ({ req, user, student }) => {
    const body = await parseBody(
      req,
      z.discriminatedUnion("section", [
        profilePersonalSchema.extend({ section: z.literal("personal") }),
        profileContactSchema.extend({ section: z.literal("contact") }),
      ])
    );
    if (body.section === "personal") {
      const { section: _section, ...rest } = body;
      void _section;
      await updatePersonal(student!, rest);
    } else {
      const { section: _section, ...rest } = body;
      void _section;
      await updateContact(user!, student!, rest);
    }
    return getOwnProfile(user!);
  },
  { auth: "student" }
);
