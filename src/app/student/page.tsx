import type { Metadata } from "next";
import { Boundary } from "@/components/boundary";
import LoginView from "../login/view";

export const metadata: Metadata = { title: "Student login" };

export default function Page() {
  return (
    <Boundary>
      <LoginView as="student" />
    </Boundary>
  );
}
