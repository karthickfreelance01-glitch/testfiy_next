import { Suspense, type ReactNode } from "react";
import { LoadingBlock } from "./ui";

/**
 * Pages are client views that read the URL, the clock and the session in the
 * browser. With Cache Components they render inside a Suspense boundary so the
 * static shell is just this fallback.
 */
export function Boundary({ children }: { children: ReactNode }) {
  return <Suspense fallback={<LoadingBlock className="min-h-[50vh]" />}>{children}</Suspense>;
}
