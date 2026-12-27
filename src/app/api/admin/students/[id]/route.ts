import { api, intParam, parseBody } from "@/lib/api";
import { deleteStudent, getStudentDetail, updateStudent } from "@/services/student.service";
import { adminStudentSchema } from "@/validations/admin";

type P = { id: string };

export const GET = api<P>(async ({ params }) => getStudentDetail(intParam(params.id)), { auth: "admin", permission: "students.view" });

export const PUT = api<P>(
  async ({ params, req, user, ip }) => updateStudent(user!, intParam(params.id), await parseBody(req, adminStudentSchema), ip),
  { auth: "admin", permission: "students.manage" }
);

export const DELETE = api<P>(
  async ({ params, user, ip }) => {
    await deleteStudent(user!, intParam(params.id), ip);
    return { deleted: true };
  },
  { auth: "admin", permission: "students.manage" }
);
