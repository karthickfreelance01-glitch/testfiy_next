import type { Metadata } from "next";
import { Boundary } from "@/components/boundary";
import LoginView from "../login/view";

export const metadata: Metadata = { title: "Administrator login" };

export default function Page() {
  return (
    <Boundary>
      <LoginView as="admin" />
    </Boundary>
  );
}
