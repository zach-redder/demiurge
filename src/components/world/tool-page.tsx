import { Suspense, type ReactNode } from "react";
import { Opening } from "@/components/shell/opening";
import { tools } from "@/lib/sections";
import { PageSkeleton } from "./page-skeleton";

/** The frame of a tool page: its name, what it's for, and its content once that has loaded. */
export function ToolPage({ href, children }: { href: string; children: ReactNode }) {
  const tool = tools.find((t) => t.href === href)!;
  return <main><Opening title={tool.label} icon={tool.icon} seed={tool.label.length * 5}>{tool.about}</Opening><div className="max-w-page px-4 pb-24 md:px-12"><Suspense fallback={<PageSkeleton />}>{children}</Suspense></div></main>;
}
