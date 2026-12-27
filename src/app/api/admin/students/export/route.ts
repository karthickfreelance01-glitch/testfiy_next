import { api, parseQuery } from "@/lib/api";
import { csvResponse } from "@/lib/csv";
import { fmtDate } from "@/lib/format";
import { exportStudents } from "@/services/student.service";
import { studentFilterSchema } from "@/validations/admin";

export const GET = api(
  async ({ req }) => {
    const q = parseQuery(req, studentFilterSchema);
    const rows = await exportStudents(q);
    return csvResponse(
      `students-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Reg. No.", "Name", "Email", "Mobile", "Gender", "DOB", "Category", "Father", "Mother", "City", "State", "Address", "Batch", "Plan", "Payment", "Registration", "Account", "Registered"],
      rows.map((s) => [s.regNo, s.name, s.email, s.mobile, s.gender, s.dob, s.category, s.fatherName, s.motherName, s.city, s.state, s.address, s.batch?.code ?? "", s.plan?.name ?? "", s.paymentStatus, s.registrationStatus, s.status, fmtDate(s.createdAt)])
    );
  },
  { auth: "admin", permission: "students.view" }
);
