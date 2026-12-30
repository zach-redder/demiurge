"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { Starfield } from "@/components/ui/atmosphere";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { formatWhen } from "@/lib/release";
import type { Line, Panel } from "@/lib/slate";
import type { StoryData } from "@/server/world/stories";
import type { SlatePiece } from "./slate-card";

export type Meeting = StoryData["convergences"][number] & { look: string };
const years = ([a, b]: [number, number]) => { const from = new Date(a).getUTCFullYear(), to = new Date(b - 1).getUTCFullYear(); return from === to ? String(from) : `${from} to ${to}`; };
const seedOf = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

/** One stretch of the saga under its own sky, with its pieces standing on either side of an engraved line. */
export function SlatePanel({ panel, line, meetings, card, onAdd, target, full, sizes }: {
  panel: Panel<SlatePiece>; line: Line<SlatePiece> | null; meetings: Meeting[]; card: (p: SlatePiece, left?: boolean) => ReactNode; onAdd?: () => void; target?: boolean; full?: boolean; sizes: { card: number; headliner: number };
}) {
  const name = panel.phaseId && !full ? <Link href={`/e/${panel.phaseId}`} className="pointer-events-auto rounded-control transition-colors hover:text-accent">{panel.title}</Link> : panel.title;
  const here = meetings.map((m) => ({ ...m, mine: panel.pieces.filter((p) => m.pieces.includes(p.id)) })).filter((m) => m.mine.length > 1);
  const add = onAdd && <Button data-edits size="sm" look="quiet" onClick={onAdd} aria-label={`Add a piece to ${panel.title}`}><PlusIcon aria-hidden className="size-4" />Add a piece</Button>;
  if (!line) {
    return (
      <section aria-label={panel.title} data-accent={panel.accent ?? undefined} className="relative isolate overflow-hidden border-b px-4 py-12">
        <div aria-hidden className="phase-sky absolute inset-0 -z-10"><Starfield seed={seedOf(panel.id)} /></div>
        <h2 className="font-display text-display-sm font-semibold">{name}</h2><p className="text-ui-sm text-muted">{years(panel.range)}</p>
        {panel.summary && <p className="mt-2 max-w-measure font-reading text-muted">{panel.summary}</p>}
        <ol className="mt-6 border-l border-accent-line pl-6">
          {panel.pieces.map((p) => <li key={p.id} className="relative pb-8 last:pb-2"><span aria-hidden className="absolute -left-6 top-1 size-2 -translate-x-1/2 rounded-full bg-accent shadow-glow" /><span className="text-ui-xs text-muted">{formatWhen(p.release)}{meetings.filter((m) => m.pieces.includes(p.id)).map((m) => `, part of ${m.title}`)}</span>{card(p, true)}</li>)}
        </ol>
        {!panel.pieces.length && <p className="text-ui-sm text-muted">Nothing here yet.</p>}{add}
      </section>
    );
  }
  return (
    <section aria-label={panel.title} data-panel={panel.id} data-accent={panel.accent ?? undefined} className={cx("relative isolate overflow-hidden border-b transition-shadow", full ? "h-dvh" : panel.pieces.some((p) => p.imageId) ? "h-slate" : "h-slate-low", target && "ring-2 ring-inset ring-accent")}>
      <div aria-hidden className="phase-sky absolute inset-0 -z-10"><Starfield seed={seedOf(panel.id)} count={180} /></div>
      <div tabIndex={line.width > 0 ? 0 : undefined} role="group" aria-label={`${panel.title}, in release order`} className="absolute inset-0 overflow-x-auto overflow-y-hidden -outline-offset-2">
        <div data-line className="relative h-full" style={{ width: line.width }}>
          {here.map((m) => {
            const xs = line.items.filter((i) => m.pieces.includes(i.piece.id)).map((i) => ({ x: i.x, half: (i.piece.headliner ? sizes.headliner : sizes.card) / 2 })), from = Math.min(...xs.map((i) => i.x - i.half)), to = Math.max(...xs.map((i) => i.x + i.half));
            return <div key={m.id} data-accent={m.look} className="absolute inset-y-0 border-x border-accent-line bg-accent-soft" style={{ left: from, width: to - from }}><Link href={`/e/${m.id}`} className="absolute inset-x-0 top-3 truncate px-3 text-center text-ui-xs font-medium text-accent hover:underline">{m.title}</Link></div>;
          })}
          <ol>
            {line.items.map((i) => {
              const above = i.side === "above", stem = <span aria-hidden className={cx("w-px bg-text/60", i.level && !i.piece.headliner ? "h-24" : "h-12")} />, dot = <span aria-hidden className="size-2 rounded-full bg-text shadow-glow" />;
              const date = <span className="whitespace-nowrap text-ui-xs font-medium">{formatWhen(i.piece.release!)}</span>;
              return (
                <li key={i.piece.id} data-piece={i.piece.id} style={{ left: i.x, width: i.piece.headliner ? sizes.headliner : sizes.card }} className={cx("absolute flex -translate-x-1/2 flex-col items-center transition-all duration-(--t-page)", above ? "bottom-1/2 pb-6" : "top-1/2 pt-6")}>
                  {above ? <>{card(i.piece)}{stem}{dot}<span className="mt-1">{date}</span></> : <><span className="mb-1">{date}</span>{dot}{stem}{card(i.piece)}</>}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-1/2 flex h-8 -translate-y-1/2 items-center justify-center gap-4 border-y border-text/40 bg-canvas/50">
        <h2 className="truncate font-display text-section font-semibold">{name}</h2><span className="shrink-0 text-ui-xs text-muted">{years(panel.range)}</span>
      </div>
      {!panel.pieces.length && !full && <p className="pointer-events-none absolute inset-x-0 bottom-24 text-center text-ui-sm text-muted">Nothing here yet. Drag a piece onto the line.</p>}
      {add && <div className="absolute bottom-2 right-2">{add}</div>}
    </section>
  );
}
