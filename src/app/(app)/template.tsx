import { ViewTransition } from "react";

/** Remounts on every screen change, so React runs the page-out / page-in view transition (see globals.css). */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-in" exit="page-out" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
