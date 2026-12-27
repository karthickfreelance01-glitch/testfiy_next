import { api, paginated, parseBody, parseQuery } from "@/lib/api";
import { createStudent, listStudents } from "@/services/student.service";
import { adminStudentSchema, studentFilterSchema } from "@/validations/admin";

export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, studentFilterSchema);
    const { rows, total, stats } = await listStudents(q);
    return paginated(rows, total, q.page, q.pageSize, { stats });
  },
  { auth: "admin", permission: "students.view" }
);

export const POST = api(
  async ({ req, user, ip }) => createStudent(user!, await parseBody(req, adminStudentSchema), ip),
  { auth: "admin", permission: "students.manage" }
);
