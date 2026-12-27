import { api } from "@/lib/api";
import { csvResponse } from "@/lib/csv";
import { IMPORT_COLUMNS, IMPORT_SAMPLE_ROWS } from "@/services/question.service";

export const GET = api(async () => csvResponse("question-import-template.csv", [...IMPORT_COLUMNS], IMPORT_SAMPLE_ROWS), {
  auth: "admin",
  permission: "questions.manage",
});
