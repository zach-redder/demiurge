"use client";

import { PencilSimpleIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AboutLink, AddLink } from "@/components/entry/links";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icon";
import { Picture } from "@/components/ui/picture";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { formatTimes, type FullCalendar } from "@/lib/calendar";
import { lifeAt, ringOf, tieAt, yearsOf, type Tie } from "@/lib/people";
import type { EntryLink as LinkRow } from "@/server/world/entries";
import type { PeopleView } from "@/server/world/people";
import { YearBar } from "./year-bar";

const MOST = 12;
function plan(c: FullCalendar, view: PeopleView) { const near = new Set(view.ties.flatMap((t) => [t.a, t.b])); return { people: new Map(view.people.map((p) => [p.id, p])), years: yearsOf(c, view.people.filter((p) => near.has(p.id)), view.ties) }; }
/** Someone and the people around them: how each is tied to them, and to one another. */
export function Relationships({ id, title, view, links }: { id: string; title: string; view: PeopleView; links: LinkRow[] }) {
  const { calendar: c, lookOf } = useWorld(), [at, setAt] = useState<number | null>(null), [over, setOver] = useState<string | null>(null), [about, setAbout] = useState<LinkRow | null>(null);
  const { people, years } = useMemo(() => plan(c, view), [c, view]), mine = view.ties.filter((t) => t.a === id || t.b === id), other = (t: Tie) => (t.a === id ? t.b : t.a);
  // Whoever is tied most closely comes first, so those are the ones drawn when there are too many.
  const all = [...Map.groupBy(mine, other)].sort((a, b) => b[1].length - a[1].length), ring = all.slice(0, MOST), spots = ringOf(ring.length), where = new Map<string, [number, number]>([[id, [0.5, 0.5]], ...ring.map(([x], i) => [x, spots[i]] as [string, [number, number]])]);
  const seen = (t: Tie) => tieAt(c, t, at) !== "ahead" && lifeAt(c, people.get(t.a), at) !== "unborn" && lifeAt(c, people.get(t.b), at) !== "unborn", says = (t: Tie) => (t.a === id ? t.name : t.inverse), pct = (n: number) => `${(n * 100).toFixed(2)}%`;
  const line = (t: Tie) => { const a = where.get(t.a), b = where.get(t.b); return a && b ? { x1: pct(a[0]), y1: pct(a[1]), x2: pct(b[0]), y2: pct(b[1]) } : null; };
  const chip = (x: string, i?: number) => {
    const p = people.get(x), spot = where.get(x)!, state = lifeAt(c, p, at); if (!p || state === "unborn") return null;
    const words = i === undefined ? [] : [...new Set(ring[i][1].filter(seen).map(says))];
    return (
      <li key={x} style={{ left: pct(spot[0]), top: pct(spot[1]) }} className="absolute z-10 w-24 -translate-x-1/2 -translate-y-1/2 @palette:w-lane">
        <Link href={`/e/${x}`} data-accent={lookOf(p).accent} onMouseEnter={() => setOver(x)} onMouseLeave={() => setOver(null)} onFocus={() => setOver(x)} onBlur={() => setOver(null)} className="group grid justify-items-center gap-1 rounded-card text-center">
          <span className={cx("grid place-items-center overflow-hidden rounded-full border bg-overlay shadow-lit transition-colors group-hover:border-accent", x === id ? "size-16 border-brass" : "size-12", state === "dead" && "border-dashed")}>{p.imageId ? <Picture id={p.imageId} alt="" className={cx("size-full object-cover", state === "dead" && "opacity-60")} /> : <Icon name={lookOf(p).icon} className="size-icon text-accent" />}</span>
          <span className={cx("max-w-full rounded-control bg-panel px-1 text-ui-xs font-medium @palette:text-ui-sm", state === "dead" && "text-muted")}>{p.title || "Untitled"}</span>
          {words.length > 0 && <span className="max-w-full rounded-control bg-panel px-1 text-ui-xs text-muted">{words.join(", ")}</span>}
        </Link>
      </li>
    );
  };
  return (
    <section aria-labelledby="relationships">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2"><h2 id="relationships" className="font-display text-section font-semibold">Relationships</h2>{mine.length > 0 && <YearBar years={years} at={at} setAt={setAt} />}<AddLink self={{ id, title: title || "This person" }} people /></div>
      {mine.length ? (
        <>
          <div className="relative h-slate-low overflow-hidden rounded-card border bg-panel shadow-lit">
            <svg aria-hidden className="absolute inset-0 size-full">{view.ties.map((t) => { const l = line(t), own = t.a === id || t.b === id; return l && seen(t) && <line key={t.id} {...l} strokeWidth={own ? 2 : 1} strokeDasharray={tieAt(c, t, at) === "over" ? "3 5" : undefined} className={cx("transition-opacity duration-200", own ? "stroke-brass" : "stroke-control", over && over !== id && t.a !== over && t.b !== over && "opacity-20")} />; })}</svg>
            <ul>{chip(id)}{ring.map(([x], i) => chip(x, i))}</ul>
          </div>
          {all.length > MOST && <p className="mt-2 text-ui-xs text-faint">The {MOST} closest are drawn. All {all.length} are listed below.</p>}
          <ul className="mt-6 grid gap-x-8 gap-y-3 text-ui-sm @palette:grid-cols-2">{mine.filter(seen).map((t) => { const p = people.get(other(t)), row = links.find((l) => l.id === t.id), dates = formatTimes(c, { from: t.starts ?? undefined, to: t.ends ?? undefined }); return p && (
            <li key={t.id} className="group min-w-0">
              <span className="flex min-w-0 items-center gap-2"><span className="shrink-0 text-muted first-letter:uppercase">{says(t)}</span><EntryLink entry={p} className="min-w-0" />{row && <button type="button" data-edits aria-label={`Describe how ${title || "this person"} is ${says(t)} ${p.title}`} onClick={() => setAbout(row)} className="grid size-6 shrink-0 place-items-center rounded-control text-faint transition-colors hover:text-text max-md:size-touch"><PencilSimpleIcon aria-hidden className="size-3" /></button>}</span>
              {(dates || t.note) && <p className="text-ui-xs text-muted">{[dates, t.note].filter(Boolean).join(". ")}</p>}
            </li>); })}</ul>
        </>
      ) : <p className="text-ui-sm text-muted">Friends, rivals, teachers, family. Add one and it’s drawn here.</p>}
      {about && <AboutLink key={about.id} link={about} onClose={() => setAbout(null)} />}
    </section>
  );
}
