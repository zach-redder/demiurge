"use client";

import { useRef, type PointerEvent } from "react";
import { Popover } from "radix-ui";
import { cx } from "@/components/ui/cx";
import { floating } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { formatWhen } from "@/lib/release";
import type { TitleStyle } from "@/lib/story";
import type { Piece } from "@/server/world/stories";
import { TitleArt } from "./title-art";

export type SlatePiece = Piece & { look: TitleStyle | null; kicker: string };
export type Grab = { id: string; /** Where the middle of the card is */ x: number; y: number; pointer: { x: number; y: number } };
const FAR_ENOUGH = 6;

/** What a card shows, wherever it stands. */
export function CardFace({ piece: p, left, still }: { piece: SlatePiece; left?: boolean; still?: boolean }) {
  return (
    <span className={cx("flex flex-col gap-1", left ? "items-start text-left" : "items-center text-center", p.canon === "Retired" && "opacity-50")}>
      {p.imageId && <Picture id={p.imageId} alt="" className={cx("mb-1 rounded-card border border-accent-line object-cover shadow-lit", p.headliner ? "h-poster" : "h-24", !still && "transition group-hover:brightness-110")} />}
      {p.kicker && <span className="max-w-full truncate rounded-control bg-brass px-2 text-ui-xs font-medium text-canvas">{p.kicker}</span>}
      <TitleArt title={p.title} look={p.look} large={p.headliner} />
      {p.medium && <span className="text-ui-xs text-muted">{p.medium}</span>}
    </span>
  );
}

/** A title card: click for a quick look, click again to open the page, or drag it to a new date. */
export function SlateCard({ piece, open, onOpen, onVisit, onGrab, onDrop, faded, left, children }: {
  piece: SlatePiece; open: boolean; onOpen: (id: string | null) => void; onVisit: (id: string) => void; onGrab?: (g: Grab | null) => void; onDrop?: (g: Grab) => void; faded?: boolean; left?: boolean; children: React.ReactNode;
}) {
  const hold = useRef<{ x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null), dragged = useRef(false), button = useRef<HTMLButtonElement>(null);
  const at = (e: PointerEvent): Grab => ({ id: piece.id, x: e.clientX - hold.current!.dx, y: e.clientY - hold.current!.dy, pointer: { x: e.clientX, y: e.clientY } });
  const cancel = () => { hold.current = null; onGrab?.(null); };
  return (
    <Popover.Root open={open} onOpenChange={(o) => { if (!o) onOpen(null); }}>
      <Popover.Anchor asChild>
        <button ref={button} type="button" aria-haspopup="dialog" aria-expanded={open} data-title={piece.title} data-when={piece.release ?? ""}
          className={cx("group w-full rounded-card p-1 transition-opacity", onGrab && "cursor-grab select-none", faded && "opacity-30")}
          onPointerDown={(e) => { dragged.current = false; if (!onGrab || e.button || e.pointerType === "touch") return; /* Held from the start, so a quick flick can’t leave the card behind */ e.currentTarget.setPointerCapture(e.pointerId); const b = e.currentTarget.getBoundingClientRect(); hold.current = { x: e.clientX, y: e.clientY, dx: e.clientX - (b.left + b.width / 2), dy: e.clientY - (b.top + b.height / 2), moved: false }; }}
          onPointerMove={(e) => {
            const h = hold.current;
            if (!h) return;
            if (!h.moved) { if (Math.hypot(e.clientX - h.x, e.clientY - h.y) < FAR_ENOUGH) return; h.moved = true; dragged.current = true; onOpen(null); }
            onGrab?.(at(e));
          }}
          onPointerUp={(e) => { const g = hold.current?.moved ? at(e) : null; hold.current = null; if (g) { onGrab?.(null); onDrop?.(g); } }}
          onPointerCancel={cancel}
          onDragStart={(e) => e.preventDefault()}
          onKeyDown={(e) => { if (e.key === "Escape" && hold.current?.moved) cancel(); }}
          onClick={() => { if (dragged.current) { dragged.current = false; return; } if (open) onVisit(piece.id); else onOpen(piece.id); }}
        ><CardFace piece={piece} left={left} /><span className="sr-only">, {piece.release ? formatWhen(piece.release) : "no date"}</span></button>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content aria-label={`About ${piece.title}`} side="right" align="center" sideOffset={8} collisionPadding={16} onInteractOutside={(e) => { if (button.current?.contains(e.target as Node)) e.preventDefault(); }} className={cx(floating, "max-h-(--radix-popover-content-available-height) w-aside max-w-full overflow-y-auto p-4")}>{open && children}</Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
