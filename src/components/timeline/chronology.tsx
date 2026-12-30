"use client";

import { MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Checkbox } from "@/components/ui/inputs";
import { Popover } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useWorld } from "@/components/world/context";
import { BriefPreview } from "@/components/world/entry-link";
import { MultiPick } from "@/components/world/filter-bar";
import { dateAt, eraStart, formatDate, formatTimes, rangeOf, startOf } from "@/lib/calendar";
import { pack, rulerStep } from "@/lib/lanes";
import type { Chronology, LaneKind } from "@/server/world/stories";
import { useSize } from "./use-size";

type Item = Chronology["items"][number];
type Bar = { item: Item; key: string; from: number; to: number; /** Where it really ends; its name may need more room */ end: number; row: number; open: boolean; point: boolean };
const NONE = "none", POSITION = "demiurge:time", STEP = 1.5;
/** Room a name needs beside a short bar, in pixels. Close enough to keep names apart. */
const nameWidth = (title: string) => Math.min(title.length, 32) * 8 + 32;

/** The world's own history: eras as bands, events as markers, spans as bars, and the stories as brackets above them. */
export function ChronologyView({ data, by }: { data: Chronology; by: LaneKind | null }) {
  const { calendar: c, lookOf, typeOf } = useWorld(), router = useRouter(), [ref, size] = useSize(), scroller = useRef<HTMLDivElement | null>(null);
  const frame = useCallback((el: HTMLDivElement | null) => { scroller.current = el; const stop = ref(el); return () => { stop?.(); scroller.current = null; }; }, [ref]);
  const [scale, setScale] = useState<number | null>(null), [retired, setRetired] = useState(false), [kinds, setKinds] = useState<string[]>([]), centre = useRef<number | null>(null);
  const items = useMemo(() => data.items.filter((i) => (retired || i.canon !== "Retired") && i.key !== "era" && (!kinds.length || kinds.includes(i.typeId))), [data.items, retired, kinds]);
  const placed = useMemo(() => items.flatMap((item) => {
    const states = (item.times.states ?? []).flatMap((s) => startOf(c, s.at) ?? []), r = rangeOf(c, item.times, item.key === "event" || item.key === "piece") ?? (states.length ? [Math.min(...states), Infinity] : null);
    return r ? [{ item, from: r[0], to: r[1] }] : [];
  }), [items, c]);
  // An open last era reaches a little past the last thing that happens in it.
  const total = useMemo(() => { const last = c.eras.at(-1), start = last ? eraStart(c, last.id)! : 0, ends = placed.flatMap((p) => [p.from, p.to].filter(Number.isFinite)); return last?.years ? start + last.years : Math.max(start + 10, ...ends.map((e) => e + Math.max(2, (e - start) * 0.08))); }, [c, placed]);

  // Names beside the last things to happen need room of their own.
  const room = size?.width ?? 0, margin = Math.min(240, room * 0.3), fit = (room - margin) / total, perYear = Math.max(fit, scale ?? fit), width = total * perYear + margin;
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(POSITION) ?? "null") as { at: number; scale: number } | null; if (saved && Number.isFinite(saved.at) && Number.isFinite(saved.scale)) { centre.current = saved.at; queueMicrotask(() => setScale(saved.scale)); } } catch { /* No saved place: start with everything in view */ }
  }, []);
  // Zooming keeps the same moment in the middle.
  useEffect(() => { const el = scroller.current; if (el && centre.current !== null) el.scrollLeft = centre.current * perYear - el.clientWidth / 2; }, [perYear]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const keep = (at: number, scale: number) => { try { localStorage.setItem(POSITION, JSON.stringify({ at, scale })); } catch { /* Private windows may refuse */ } };
  const remember = () => { const el = scroller.current!; centre.current = (el.scrollLeft + el.clientWidth / 2) / perYear; clearTimeout(timer.current); timer.current = setTimeout(() => keep(centre.current!, perYear), 200); };
  const zoom = (by: number) => { const el = scroller.current!; centre.current ??= (el.scrollLeft + el.clientWidth / 2) / perYear; const next = Math.min(4000, Math.max(fit, perYear * by)); clearTimeout(timer.current); keep(centre.current, next); setScale(next); };

  const lay = (list: typeof placed): Bar[] => pack(list.map(({ item, from, to }) => {
    const a = Math.max(0, from) * perYear, end = Math.min(to, total) * perYear, point = item.key === "event" && end - a < 12;
    return { item, key: item.id, from: a, end, to: Math.max(end, a + nameWidth(item.title)), open: !Number.isFinite(to), point };
  }), 8);
  const pieces = placed.filter((p) => p.item.key === "piece"), rest = placed.filter((p) => p.item.key !== "piece"), inLanes = by === "character" || by === "series";
  const lanes = by ? [...data.lanes.map((l) => ({ id: l.id, title: l.title, href: `/e/${l.id}`, bars: lay((inLanes ? placed : rest).filter((p) => p.item.lanes.includes(l.id))) })), { id: NONE, title: "Everything else", href: "", bars: lay(rest.filter((p) => !p.item.lanes.length)) }].filter((l) => l.bars.length) : [{ id: NONE, title: "", href: "", bars: lay(rest) }];
  const step = rulerStep(perYear, 96), marks = c.eras.flatMap((e, i) => {
    const from = eraStart(c, e.id)!, to = i === c.eras.length - 1 ? total : from + (e.years ?? 100), out: number[] = [];
    for (let y = from + step; y < to - step / 4 && out.length < 500; y += step) out.push(y);
    return out;
  });
  const used = [...new Set(data.items.map((i) => i.typeId))].flatMap((id) => typeOf(id) ?? []).filter((t) => t.key !== "era");

  const bar = (b: Bar) => {
    const look = lookOf(b.item), bracket = b.item.key === "piece", long = Math.max(b.end - b.from, 2), when = formatTimes(c, b.item.times);
    return (
      <li key={b.key} data-accent={look.accent} style={{ left: b.from, top: `calc(var(--spacing-8) * ${b.row})`, minWidth: long }} className="absolute h-6">
        <Popover aria-label={`About ${b.item.title}`} trigger={
          <button type="button" aria-label={`${b.item.title}, ${when || "changes over time"}`} className="group relative flex h-6 min-w-full items-center rounded-control text-ui-xs">
            {b.point ? <span aria-hidden className="size-3 shrink-0 rotate-45 border border-accent bg-accent-soft transition-colors group-hover:bg-accent" />
              : <span aria-hidden style={{ width: long }} className={cx("absolute inset-y-0 left-0 transition-colors", bracket ? "rounded-t-control border-x-2 border-t-2 border-accent group-hover:bg-accent-soft" : "rounded-control border border-accent-line bg-accent-soft group-hover:border-accent", b.open && "mask-r-from-70%")} />}
            {(b.item.times.states ?? []).map((s) => { const x = startOf(c, s.at); return x === null ? null : <span key={s.id} aria-hidden title={s.label} style={{ left: x * perYear - b.from }} className="absolute inset-y-0 w-1 rounded-full bg-accent" />; })}
            <span className="sticky left-2 max-w-aside truncate whitespace-nowrap px-2">{b.item.title}</span>
          </button>}>
          <div className="grid gap-3"><BriefPreview entry={b.item} />{when && <p className="text-ui-sm text-muted">{when}</p>}{(b.item.times.states ?? []).map((s) => <p key={s.id} className="text-ui-sm"><span className="text-muted">{formatDate(c, s.at)}: </span>{s.label}</p>)}<Button asChild size="sm" look="primary" className="justify-self-start"><Link href={`/e/${b.item.id}`}>Open page</Link></Button></div>
        </Popover>
      </li>
    );
  };
  const row = (id: string, title: string, href: string, bars: Bar[]) => (
    <section key={id} aria-label={title || "History"} className="border-t">
      {title && <h2 className="sticky left-0 w-max max-w-list truncate px-4 pt-2 text-ui-xs font-medium text-muted">{href ? <Link href={href} className="transition-colors hover:text-text">{title}</Link> : title}</h2>}
      <ul className="relative my-2" style={{ height: `calc(var(--spacing-8) * ${Math.max(0, ...bars.map((b) => b.row + 1))})` }}>{bars.map(bar)}</ul>
    </section>
  );

  if (!c.eras.length) return <div className="grid justify-items-start gap-4 px-4 py-12 md:px-12"><p className="max-w-measure font-reading text-prose text-muted">History needs a calendar. Name the first era of your world, then give events, people and places their dates.</p><Button asChild look="primary"><Link href="/settings/calendar">Set up the calendar</Link></Button></div>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 md:px-12">
        <div className="w-menu"><Select aria-label="Lanes" value={by ?? NONE} onValueChange={(v) => router.replace(v === NONE ? "/timeline/story" : `/timeline/story?lanes=${v}`, { scroll: false })} options={[{ value: NONE, label: "One lane" }, { value: "region", label: "By region" }, { value: "faction", label: "By faction" }, { value: "character", label: "By character" }, { value: "series", label: "By series" }]} /></div>
        <MultiPick label="Show" options={used.map((t) => ({ value: t.id, label: t.plural }))} values={kinds} onChange={setKinds} />
        {data.items.some((i) => i.canon === "Retired") && <Checkbox label="Show retired" checked={retired} onCheckedChange={(on) => setRetired(on === true)} />}
        <div className="ml-auto flex items-center"><IconButton label="Zoom out" disabled={perYear <= fit} onClick={() => zoom(1 / STEP)}><MagnifyingGlassMinusIcon /></IconButton><IconButton label="Zoom in" onClick={() => zoom(STEP)}><MagnifyingGlassPlusIcon /></IconButton><Button size="sm" look="quiet" disabled={perYear <= fit} onClick={() => { clearTimeout(timer.current); try { localStorage.removeItem(POSITION); } catch { /* Nothing was kept */ } centre.current = null; setScale(null); }}>Show everything</Button><Button asChild size="sm" look="quiet"><Link href="/settings/calendar">Edit calendar</Link></Button></div>
      </div>
      <div ref={frame} tabIndex={0} role="group" aria-label="History of the world" onScroll={remember} className="overflow-x-auto border-y -outline-offset-2">
        {size && <div className="relative isolate min-h-slate-low" style={{ width }}>
          {c.eras.map((e, i) => { const from = eraStart(c, e.id)!, to = i === c.eras.length - 1 ? total : from + (e.years ?? 100); return (
            <div key={e.id} data-accent={e.accent ?? (["violet", "pale", "teal", "ember"] as const)[i % 4]} style={{ left: from * perYear, width: (to - from) * perYear + (i === c.eras.length - 1 ? margin : 0) }} className="absolute inset-y-0 -z-10 border-l border-accent-line bg-linear-to-b from-accent-soft to-transparent first:border-l-0"><Link href={`/e/${e.id}`} className="sticky left-0 inline-block max-w-full truncate px-4 py-2 font-display text-section font-semibold transition-colors hover:text-accent">{e.title}</Link></div>
          ); })}
          <div aria-hidden className="relative h-rail pt-control">{marks.map((y) => { const d = dateAt(c, y)!; return <span key={y} style={{ left: y * perYear }} className="absolute border-l border-control pl-1 text-ui-xs text-faint">{d.year.toLocaleString("en")}</span>; })}</div>
          {pieces.length > 0 && !inLanes && row("stories", "Stories", "", lay(pieces))}
          {lanes.map((l) => row(l.id, l.title, l.href, l.bars))}
          {!placed.length && <p className="sticky left-0 max-w-measure px-4 py-12 font-reading text-prose text-muted">Nothing has a date yet. Every page has a place for one, under “In the world’s time”.</p>}
        </div>}
      </div>
      <p className="px-4 py-3 text-ui-xs text-muted md:px-12">Scroll sideways to move through history. {placed.length} of {data.items.length} dated pages shown.</p>
    </div>
  );
}
