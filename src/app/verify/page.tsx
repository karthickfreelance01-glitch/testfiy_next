import type { Metadata } from "next";
import { Boundary } from "@/components/boundary";
import View from "./view";

export const metadata: Metadata = { title: "Verify Scorecard" };

export default function Page() {
  return (
    <Boundary>
      <View />
    </Boundary>
  );
}
