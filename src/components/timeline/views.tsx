"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui/cx";

const views = [{ href: "/timeline", label: "Release slate" }, { href: "/timeline/story", label: "Story chronology" }, { href: "/timeline/orders", label: "Both orders" }, { href: "/timeline/audience", label: "What the audience knows" }];
export function TimelineViews() {
  const path = usePathname();
  return (
    <nav aria-label="Timeline views" className="flex overflow-x-auto border-b px-4 md:px-12">
      {views.map((v) => <Link key={v.href} href={v.href} aria-current={path === v.href ? "page" : undefined} className={cx("-mb-px flex h-control shrink-0 items-center border-b-2 px-3 text-ui-sm -outline-offset-2 transition-colors max-md:h-touch", path === v.href ? "border-brass text-text" : "border-transparent text-muted hover:text-text")}>{v.label}</Link>)}
    </nav>
  );
}
