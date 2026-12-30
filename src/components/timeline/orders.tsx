"use client";

import Link from "next/link";
import { useState } from "react";
import { cx } from "@/components/ui/cx";
import { EntryLink } from "@/components/world/entry-link";
import { formatDate, type FullCalendar } from "@/lib/calendar";
import { formatWhen } from "@/lib/release";
import { inReleaseOrder } from "@/lib/slate";
import { inStoryOrder } from "@/lib/threads";
import type { Piece } from "@/server/world/stories";

/** The same pieces twice, as they come out and as they happen, with a line from each to itself. */
export function BothOrders({ pieces, calendar }: { pieces: Piece[]; calendar: FullCalendar }) {
  const [on, setOn] = useState<string | null>(null), live = pieces.filter((p) => p.canon !== "Retired"), told = inStoryOrder(calendar, live), known = new Set(told.map((p) => p.id));
  const release = inReleaseOrder(live).filter((p) => known.has(p.id)), both = new Set(release.map((p) => p.id)), story = told.filter((p) => both.has(p.id)), rest = live.filter((p) => !both.has(p.id)), n = release.length;
  const column = (title: string, list: Piece[], note: (p: Piece) => string) => (
    <section aria-label={title} className="min-w-0"><h2 className="mb-3 font-display text-section font-semibold">{title}</h2><ol>{list.map((p) => <li key={p.id} className="h-rail"><Link href={`/e/${p.id}`} onPointerEnter={() => setOn(p.id)} onPointerLeave={() => setOn(null)} onFocus={() => setOn(p.id)} onBlur={() => setOn(null)} className={cx("flex h-12 flex-col justify-center rounded-card border bg-panel px-3 text-ui-sm shadow-lit transition", on === p.id ? "border-brass bg-raised" : on && "opacity-50")}><span className="truncate font-medium">{p.title}</span><span className="truncate text-ui-xs text-muted">{note(p)}</span></Link></li>)}</ol></section>
  );
  return (
    <div className="grid gap-12">
      {n > 0 ? <div className="grid grid-cols-5 max-md:grid-cols-9">
        <div className="col-span-2 max-md:col-span-4">{column("As released", release, (p) => formatWhen(p.release!))}</div>
        <div className="pt-control max-md:col-span-1"><svg aria-hidden viewBox={`0 0 100 ${n}`} preserveAspectRatio="none" className="h-(--lines) w-full overflow-visible" style={{ "--lines": `calc(var(--spacing-rail) * ${n})` } as React.CSSProperties}>
          {release.map((p, i) => { const j = story.indexOf(p), y = i + 0.375, z = j + 0.375; return <path key={p.id} d={`M0 ${y} C50 ${y} 50 ${z} 100 ${z}`} fill="none" vectorEffect="non-scaling-stroke" className={cx("transition-opacity", on === p.id ? "stroke-brass" : i === j ? "stroke-control" : "stroke-pale", on && on !== p.id && "opacity-20")} strokeWidth={on === p.id ? 2 : 1} />; })}
        </svg></div>
        <div className="col-span-2 max-md:col-span-4">{column("As it happened", story, (p) => formatDate(calendar, p.times.from))}</div>
      </div> : <p className="max-w-measure font-reading text-prose text-muted">Give your pieces a release date and a place in the world’s time, and this view shows how the two orders differ.</p>}
      {n > 0 && <p className="text-ui-sm text-muted">{release.every((p, i) => story[i] === p) ? "Your pieces come out in the order they happen." : `${release.filter((p, i) => story[i] !== p).length} of ${n} pieces stand in a different place in each order.`}</p>}
      {rest.length > 0 && <section><h2 className="mb-3 font-display text-section font-semibold">Missing a date</h2><ul className="grid gap-2 text-ui-sm">{rest.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-x-3"><EntryLink entry={p} /><span className="text-muted">{!p.release && !known.has(p.id) ? "No release date, no place in the world’s time" : !p.release ? "No release date" : "No place in the world’s time"}</span></li>)}</ul></section>}
    </div>
  );
}
