import type { Metadata } from "next";
import { Boundary } from "@/components/boundary";
import View from "./view";

export const metadata: Metadata = { title: "Question Categories" };

export default function Page() {
  return (
    <Boundary>
      <View />
    </Boundary>
  );
}
