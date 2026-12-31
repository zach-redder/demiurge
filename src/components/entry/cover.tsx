"use client";

import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { useRef, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Picture } from "@/components/ui/picture";
import { fileUrl } from "@/lib/api";
import { tintOf, type Cover as CoverData } from "@/lib/tint";

const SIDE = 64;
/** Finds a picture's color. A small copy says as much about it as the whole thing. */
export async function coverFrom(id: string): Promise<CoverData> {
  const img = new Image(); img.src = fileUrl(id); await img.decode();
  const canvas = document.createElement("canvas"); canvas.width = canvas.height = SIDE; const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("This browser couldn’t read the picture."); pen.drawImage(img, 0, 0, SIDE, SIDE);
  return { id, y: 50, tint: tintOf(pen.getImageData(0, 0, SIDE, SIDE).data) };
}

/** The wide picture at the top of a page. It fades into the night before the words begin. */
export const Cover = ({ cover, ...p }: { cover: CoverData } & ComponentProps<"div">) => (
  <div {...p} className="cover-light absolute inset-x-0 top-0 -z-10 h-cover overflow-hidden"><Picture id={cover.id} alt="" loading="eager" fetchPriority="high" draggable={false} style={{ objectPosition: `50% ${cover.y}%` }} className="cover-fade size-full object-cover" /></div>
);

/** Moves the picture up and down behind its frame, by hand or with the arrow keys. */
export function MoveCover({ cover, onMove, onDone }: { cover: CoverData; onMove: (y: number) => void; onDone: () => void }) {
  const from = useRef<{ y: number; at: number } | null>(null), keep = (y: number) => Math.round(Math.min(100, Math.max(0, y)));
  return (
    <div className="absolute inset-x-0 top-0 z-10 h-cover cursor-ns-resize touch-none"
      onPointerDown={(e) => { if (e.target !== e.currentTarget) return; e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: cover.y, at: e.clientY }; }}
      onPointerMove={(e) => { if (from.current) onMove(keep(from.current.y - ((e.clientY - from.current.at) / e.currentTarget.clientHeight) * 100)); }}
      onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
      <div className="absolute right-4 top-4 flex items-center gap-3 rounded-card border bg-overlay px-3 py-2 shadow-overlay">
        <label className="flex items-center gap-3 text-ui-sm"><span className="max-md:sr-only">Drag the picture, or slide</span><input type="range" aria-label="Height of the cover picture" min={0} max={100} value={cover.y} autoFocus onChange={(e) => onMove(Number(e.target.value))} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); onDone(); } }} className="w-24 accent-brass" /></label>
        <Button size="sm" look="primary" onClick={onDone}><CheckIcon aria-hidden className="size-4" />Done</Button>
      </div>
    </div>
  );
}
