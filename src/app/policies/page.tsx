import type { Metadata } from "next";
import { Boundary } from "@/components/boundary";
import PoliciesView from "./view";

export const metadata: Metadata = { title: "Terms, privacy and refunds" };

export default function Page() {
  return (
    <Boundary>
      <PoliciesView />
    </Boundary>
  );
}
