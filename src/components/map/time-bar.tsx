"use client";

import { CaretLeftIcon, CaretRightIcon, HourglassIcon, PauseIcon, PencilSimpleIcon, PlayIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { dateAt, eraStart, formatDate, rangeOf, type FullCalendar } from "@/lib/calendar";
import type { MapEntry, Stop } from "@/lib/map";
import { useMap } from "./context";

/** How long history is: to the end of the last era, or a little past the last thing in it. */
export function lengthOfTime(c: FullCalendar, entries: Pick<MapEntry, "times">[], stops: Stop[]) {
  const last = c.eras.at(-1); if (!last) return 0;
  const start = eraStart(c, last.id)!; if (last.years) return start + last.years;
  const ends = [...entries.flatMap((e) => rangeOf(c, e.times) ?? []), ...stops.map((s) => s.at)].filter(Number.isFinite);
  return Math.max(start + 10, ...ends.map((e) => e + Math.max(2, (e - start) * 0.08)));
}
function StopDialog({ stop, onClose, onSave, onRemove }: { stop: Stop; onClose: () => void; onSave: (s: Stop) => void; onRemove?: () => void }) {
  const { calendar } = useMap(), [name, setName] = useState(stop.name), [caption, setCaption] = useState(stop.caption);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={onRemove ? "Edit moment" : "Name this moment"} description={formatDate(calendar, dateAt(calendar, stop.at) ?? undefined)}
      footer={<>{onRemove && <Button look="quiet" className="mr-auto" onClick={() => { onRemove(); onClose(); }}>Remove</Button>}<Button look="primary" disabled={!name.trim()} onClick={() => { onSave({ ...stop, name: name.trim(), caption: caption.trim() }); onClose(); }}>Save moment</Button></>}>
      <div className="grid gap-4"><Field label="Name">{(c) => <Input {...c} autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Field label="Caption" help="Shows on the map from this moment until the next one">{(c) => <Textarea {...c} rows={3} maxLength={1000} value={caption} onChange={(e) => setCaption(e.target.value)} />}</Field></div>
    </Dialog>
  );
}

const CROSSING = 45, FINE = 2000;
/** The history of the world as a line to drag along. The map shows what was there. */
export function TimeBar() {
  const { calendar: c, s, store, at, setAt, entryOf } = useMap(), [playing, setPlaying] = useState(false), [editing, setEditing] = useState<Stop | null>(null);
  const total = useMemo(() => lengthOfTime(c, s.entries, s.settings.stops), [c, s.entries, s.settings.stops]);
  const stops = useMemo(() => [...s.settings.stops].sort((a, b) => a.at - b.at), [s.settings.stops]);
  const events = useMemo(() => s.events.flatMap((e) => { const x = entryOf(e.id), r = x && rangeOf(c, x.times, true); return x && r && Number.isFinite(r[0]) ? [{ id: e.id, title: x.title, at: r[0] }] : []; }), [s.events, entryOf, c]);
  const step = useEffectEvent((seconds: number) => { const next = (at ?? 0) + (total / CROSSING) * seconds; if (next >= total) { setAt(total); setPlaying(false); } else setAt(next); });
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = performance.now();
    // About twenty moments a second is smooth enough, and leaves the rest of the time for drawing.
    const run = (now: number) => { if (now - last > 48) { step(Math.min(0.2, (now - last) / 1000)); last = now; } frame = requestAnimationFrame(run); };
    frame = requestAnimationFrame(run); return () => cancelAnimationFrame(frame);
  }, [playing]);
  if (!c.eras.length) return <p className="px-4 py-3 text-ui-sm text-muted">Give your world a calendar to scrub through its history. <Link href="/settings/calendar" className="text-brass underline underline-offset-4">Name your first era</Link></p>;
  if (at === null) return <div className="flex flex-wrap items-center gap-3 px-3 py-1"><p className="text-ui-sm text-muted">All of time at once</p><Button size="sm" look="quiet" onClick={() => setAt(kept(total) ?? total)}><HourglassIcon aria-hidden className="size-4" />Choose a moment</Button></div>;

  const share = (n: number) => `${Math.min(100, Math.max(0, (n / total) * 100))}%`, now = stops.filter((x) => x.at <= at + total / FINE).at(-1), jumps = [...new Set([...stops.map((x) => x.at), ...events.map((e) => e.at), ...c.eras.map((e) => eraStart(c, e.id)!)])].sort((a, b) => a - b), tiny = total / (FINE * 2);
  const jump = (by: 1 | -1) => { const to = by > 0 ? jumps.find((x) => x > at + tiny) : jumps.findLast((x) => x < at - tiny); if (to !== undefined) setAt(to); }, date = formatDate(c, dateAt(c, Math.min(at, total - total / 1e6)) ?? undefined), put = (list: Stop[]) => store.do({ op: "settings", stops: list });
  const passing = events.filter((e) => Math.abs(e.at - at) < Math.max(1, total / 200)).slice(0, 3);
  return (
    <div className="grid gap-2 px-3 py-2">
      {(now || passing.length > 0) && <div className="max-w-measure text-ui-sm">{now && <p><strong className="font-display font-semibold">{now.name}</strong>{now.caption && <span className="text-muted"> {now.caption}</span>}</p>}{passing.length > 0 && <p data-accent="ember" className="text-accent">{passing.map((e) => e.title).join(", ")}</p>}</div>}
      <div className="flex items-center gap-1">
        <IconButton label="Earlier" onClick={() => jump(-1)}><CaretLeftIcon /></IconButton>
        <IconButton label={playing ? "Pause" : "Play through time"} aria-pressed={playing} onClick={() => { if (!playing && at >= total - tiny) setAt(0); setPlaying(!playing); }}>{playing ? <PauseIcon /> : <PlayIcon />}</IconButton>
        <IconButton label="Later" onClick={() => jump(1)}><CaretRightIcon /></IconButton>
        <p className="min-w-0 grow truncate px-2 text-ui-sm tabular-nums">{date}</p>
        {now && Math.abs(now.at - at) < total / 100 ? <IconButton label={`Edit ${now.name}`} onClick={() => setEditing(now)}><PencilSimpleIcon /></IconButton> : <IconButton label="Name this moment" onClick={() => setEditing({ id: "", at, name: "", caption: "" })}><PlusIcon /></IconButton>}
        <IconButton label="Show all of time" onClick={() => { setPlaying(false); setAt(null); }}><XIcon /></IconButton>
      </div>
      <div className="relative">
        <input type="range" aria-label="Moment" aria-valuetext={date} min={0} max={total} step={total / FINE} value={at} onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)); }} className="block h-6 w-full cursor-pointer accent-brass max-md:h-touch" />
        <div aria-hidden className="pointer-events-none relative h-2">
          {events.map((e) => <span key={e.id} className="absolute top-0 h-1 w-px bg-ember" style={{ left: share(e.at) }} />)}{stops.map((x) => <span key={x.id} className="absolute top-0 size-1 -translate-x-1/2 rotate-45 bg-brass" style={{ left: share(x.at) }} />)}
        </div>
        <div className="relative flex border-t">
          {c.eras.map((e, i) => { const from = eraStart(c, e.id)!, to = i + 1 < c.eras.length ? eraStart(c, c.eras[i + 1].id)! : total; return <button key={e.id} type="button" title={e.title} onClick={() => setAt(from)} className="h-6 min-w-0 truncate border-l px-1 text-left text-ui-xs text-muted transition-colors first:border-l-0 hover:text-text max-md:h-touch" style={{ width: share(to - from) }}>{e.title}</button>; })}
        </div>
      </div>
      {editing && <StopDialog stop={editing} onClose={() => setEditing(null)} onSave={(x) => put(x.id ? stops.map((y) => (y.id === x.id ? x : y)) : [...stops, { ...x, id: crypto.randomUUID() }])} onRemove={editing.id ? () => put(stops.filter((x) => x.id !== editing.id)) : undefined} />}
    </div>
  );
}

/** The place in time shared with the Timeline. */
const POSITION = "demiurge:time";
export function kept(total: number): number | null { try { const x = JSON.parse(localStorage.getItem(POSITION) ?? "null") as { at?: number } | null; return x && Number.isFinite(x.at) ? Math.min(total, Math.max(0, x.at!)) : null; } catch { return null; } }
export function keepTime(at: number) { try { const x = JSON.parse(localStorage.getItem(POSITION) ?? "null") as { scale?: number } | null; localStorage.setItem(POSITION, JSON.stringify({ ...x, at })); } catch { /* Private windows may refuse */ } }
