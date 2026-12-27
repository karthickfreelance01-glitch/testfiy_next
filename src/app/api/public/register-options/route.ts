import { api } from "@/lib/api";
import { listPlans, publicSettings, upcomingSessions } from "@/services/public.service";
import { CATEGORY_OPTIONS, GENDER_OPTIONS, STATE_OPTIONS } from "@/validations/auth";

export const GET = api(
  async () => {
    const [plans, sessions, institution] = await Promise.all([listPlans(), upcomingSessions(), publicSettings()]);
    return {
      plans,
      sessions: sessions.filter((s) => s.registrationOpen && s.status !== "draft"),
      institution,
      genders: GENDER_OPTIONS,
      categories: CATEGORY_OPTIONS,
      states: STATE_OPTIONS,
    };
  },
  { auth: "public" }
);
