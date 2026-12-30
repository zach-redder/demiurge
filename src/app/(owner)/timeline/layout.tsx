import type { ReactNode } from "react";
import { TimelineViews } from "@/components/timeline/views";

export default function TimelineLayout({ children }: { children: ReactNode }) {
  return <main><h1 className="px-4 pb-4 pt-12 font-display text-display-sm font-semibold md:px-12 md:text-display">Timeline</h1><TimelineViews />{children}</main>;
}
