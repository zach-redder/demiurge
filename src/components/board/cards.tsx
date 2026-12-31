"use client";

import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { memo, useEffect, useRef } from "react";
import { cx } from "@/components/ui/cx";
import { EntryTitle } from "@/components/ui/entry";
import { Icon } from "@/components/ui/icon";
import { Picture } from "@/components/ui/picture";
import { useWorld, type Brief } from "@/components/world/context";
import { lineBetweenBoxes, type Card } from "@/lib/board";
import type { Box } from "@/lib/chart";
import { tinted } from "@/lib/tint";

type Props = { card: Card; page?: Brief; /** The page isn't in the world any more */ missing: boolean; chosen: boolean; /** The only one chosen, so it shows its handles */ alone: boolean; editing: boolean; onText: (id: string, text: string) => void; onDone: () => void; watch: (el: HTMLElement) => () => void };

/** One thing on the board. The board itself handles every press; a card only says which one it is. */
export const BoardCard = memo(function BoardCard({ card, page, missing, chosen, alone, editing, onText, onDone, watch }: Props) {
  const el = useRef<HTMLDivElement>(null), { lookOf } = useWorld();
  useEffect(() => watch(el.current!), [watch]);
  const look = page && lookOf(page), art = page?.imageId ?? page?.cover?.id, name = card.t === "page" ? page?.title || (missing ? "A page that’s gone" : "Untitled") : card.t === "picture" ? "Picture" : card.text.trim() || "Empty note";
  return (
    <div ref={el} data-card={card.id} data-accent={card.t === "note" ? card.accent ?? "faint" : look?.accent} style={{ ...tinted(page?.cover), left: card.at[0], top: card.at[1], width: card.w, ...(card.t === "picture" ? { height: card.h } : {}) }} tabIndex={editing ? -1 : 0} role="group" aria-roledescription={card.t === "note" ? "note" : card.t} aria-label={`${name.slice(0, 120)}${chosen ? ", chosen" : ""}`}
      className={cx("group/card absolute rounded-card border shadow-overlay transition-shadow", chosen ? "border-brass ring-1 ring-brass" : "border-accent-line", editing ? "cursor-text" : "cursor-grab active:cursor-grabbing", card.t === "note" ? "bg-panel" : card.t === "page" ? "accent-light bg-panel" : "bg-raised")}>
      {card.t === "note" && <div className="grid rounded-card bg-accent-soft px-4 py-3 font-reading text-ui">
        <p aria-hidden={editing} className={cx("col-start-1 row-start-1 min-h-6 whitespace-pre-wrap wrap-anywhere", editing && "invisible", !card.text && "text-faint")}>{card.text ? `${card.text}${card.text.endsWith("\n") ? " " : ""}` : "Write a note"}</p>
        {editing && <textarea aria-label="Note" autoFocus value={card.text} maxLength={10_000} placeholder="Write a note" onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)} onChange={(e) => onText(card.id, e.target.value)} onBlur={onDone} onKeyDown={(e) => { if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); onDone(); } }} className="col-start-1 row-start-1 size-full resize-none overflow-hidden bg-transparent wrap-anywhere outline-none" />}
      </div>}
      {card.t === "picture" && <Picture id={card.file} alt="" draggable={false} className="size-full rounded-card object-cover" />}
      {card.t === "page" && (page && look ? <>
        {art && <Picture id={art} alt="" draggable={false} style={page.imageId ? undefined : { objectPosition: `50% ${page.cover?.y ?? 50}%` }} className="h-24 w-full rounded-t-card object-cover" />}
        <div className="p-4"><EntryTitle as="p" title={page.title || "Untitled"} type={look} className="wrap-anywhere" /><p className="mt-1 flex items-center gap-2 text-ui-xs text-muted"><span className="text-accent"><Icon name={look.icon} className="size-4" /></span>{look.name}</p>{page.summary && <p className="mt-2 line-clamp-3 text-ui-sm text-muted">{page.summary}</p>}</div>
        <Link href={`/e/${page.id}`} draggable={false} aria-label={`Open ${page.title || "Untitled"}`} className={cx("absolute right-2 top-2 grid size-8 place-items-center rounded-control bg-overlay text-muted transition hover:text-text focus-visible:opacity-100 group-hover/card:opacity-100 max-md:hidden", !alone && "opacity-0")}><ArrowSquareOutIcon aria-hidden className="size-4" /></Link>
      </> : <p className="p-4 text-ui-sm text-muted">{missing ? "This page is in the trash, or was deleted." : "Loading…"}</p>)}
      {!editing && (["top", "right", "bottom", "left"] as const).map((side) => <span key={side} aria-hidden data-join={card.id} className={cx("absolute grid size-6 cursor-crosshair place-items-center transition-opacity group-hover/card:opacity-100 pointer-coarse:size-touch", !alone && "opacity-0", side === "top" ? "-top-3 left-1/2 -translate-x-1/2 pointer-coarse:-top-6" : side === "bottom" ? "-bottom-3 left-1/2 -translate-x-1/2 pointer-coarse:-bottom-6" : side === "left" ? "-left-3 top-1/2 -translate-y-1/2 pointer-coarse:-left-6" : "-right-3 top-1/2 -translate-y-1/2 pointer-coarse:-right-6")}><span className="size-3 rounded-full border-2 border-brass bg-canvas" /></span>)}
      {alone && !editing && <span aria-hidden data-size={card.id} className="absolute -bottom-2 -right-2 grid size-6 cursor-nwse-resize place-items-center"><span className="size-2 border-2 border-brass bg-canvas" /></span>}
    </div>
  );
});

/** A line between two cards with its words in the middle. A guess is dashed and pale; what's true is solid brass. */
export const BoardLine = memo(function BoardLine({ id, from, to, label, real, chosen, bend }: { id: string; from: Box; to: Box; label: string; real: boolean; chosen: boolean; bend: number }) {
  const { d } = lineBetweenBoxes(from, to, bend);
  return (
    <g data-line={id} className="pointer-events-auto cursor-pointer">
      <path d={d} fill="none" stroke="transparent" strokeWidth={24} />
      {chosen && <path d={d} fill="none" stroke="var(--color-brass)" strokeOpacity={0.24} strokeWidth={10} strokeLinecap="round" />}
      <path d={d} fill="none" stroke={real || chosen ? "var(--color-brass)" : "var(--color-muted)"} strokeWidth={2} strokeDasharray={real ? undefined : "2 8"} strokeLinecap="round" />
      <title>{label || "A line with no words yet"}</title>
    </g>
  );
});
export const LineLabel = memo(function LineLabel({ id, from, to, label, real, chosen, bend, names }: { id: string; from: Box; to: Box; label: string; real: boolean; chosen: boolean; bend: number; names: string }) {
  const { middle: [x, y] } = lineBetweenBoxes(from, to, bend);
  return (
    <button type="button" data-line={id} style={{ left: x, top: y }} aria-pressed={chosen} aria-label={`${real ? "Connection" : "Idea"}: ${names}${label ? `, ${label}` : ""}`}
      className={cx("absolute max-w-menu -translate-x-1/2 -translate-y-1/2 truncate rounded-full border bg-canvas px-3 py-1 text-ui-xs transition-colors hover:border-brass", chosen ? "border-brass text-text" : real ? "border-accent-line text-brass" : "border-control text-muted")}>{label || "?"}</button>
  );
});
