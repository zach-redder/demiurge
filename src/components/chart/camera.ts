"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState } from "react";
import type { Point } from "@/lib/chart";

/** Where the window is over the map: the map point in its corner, and how many pixels one unit takes. */
type Cam = { x: number; y: number; zoom: number };
const MOST = 24;
const fitted = ([w, h]: Point, box: Point, room: number): Cam => { const zoom = Math.max(0.001, Math.min((box[0] - room * 2) / w, (box[1] - room * 2) / h)); return { x: (w - box[0] / zoom) / 2, y: (h - box[1] / zoom) / 2, zoom }; };

/** Moving around a map. Until someone moves, the whole map fits the window, whatever size that is. */
export function useCamera(size: Point, svg: SVGSVGElement | null, { room = 0, wheel }: { room?: number; /** `always` zooms on any wheel turn; `ctrl` leaves plain scrolling to the page */ wheel: "always" | "ctrl" }) {
  const [box, setBox] = useState<Point>([0, 0]), [own, setOwn] = useState<Cam | null>(null), ready = box[0] > 0, home = useMemo(() => fitted(size, box, room), [size, box, room]), cam = own ?? home;
  useEffect(() => { if (!svg) return; const see = new ResizeObserver(([e]) => setBox([e.contentRect.width, e.contentRect.height])); see.observe(svg); return () => see.disconnect(); }, [svg]);
  const zoomAt = useCallback((by: number, at?: Point) => setOwn((c) => { const now = c ?? home, zoom = Math.min(MOST, Math.max(home.zoom / 4, now.zoom * by)), [px, py] = at ?? [box[0] / 2, box[1] / 2]; return { zoom, x: now.x + px / now.zoom - px / zoom, y: now.y + py / now.zoom - py / zoom }; }), [home, box]);
  const pan = useCallback((dx: number, dy: number) => setOwn((c) => { const now = c ?? home; return { ...now, x: now.x - dx / now.zoom, y: now.y - dy / now.zoom }; }), [home]);
  const inside = (e: { clientX: number; clientY: number }): Point => { const r = svg?.getBoundingClientRect(); return r ? [e.clientX - r.left, e.clientY - r.top] : [0, 0]; };
  const turn = useEffectEvent((e: WheelEvent) => {
    if (wheel === "ctrl" && !e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    if (e.shiftKey && !e.ctrlKey) pan(-(e.deltaX || e.deltaY), 0); else zoomAt(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.01 : 0.004)), inside(e));
  });
  useEffect(() => { if (!svg) return; const on = (e: WheelEvent) => turn(e); svg.addEventListener("wheel", on, { passive: false }); return () => svg.removeEventListener("wheel", on); }, [svg]);
  return {
    ready, zoom: cam.zoom, moved: own !== null, viewBox: ready ? `${cam.x} ${cam.y} ${box[0] / cam.zoom} ${box[1] / cam.zoom}` : `0 0 ${size[0]} ${size[1]}`,
    zoomAt, pan, inside, fit: () => setOwn(null), middle: [cam.x + box[0] / cam.zoom / 2, cam.y + box[1] / cam.zoom / 2] as Point,
    toMap: (e: { clientX: number; clientY: number }): Point => { const [x, y] = inside(e); return [cam.x + x / cam.zoom, cam.y + y / cam.zoom]; },
    toWindow: ([x, y]: Point): Point => [(x - cam.x) * cam.zoom, (y - cam.y) * cam.zoom],
  };
}
export type Camera = ReturnType<typeof useCamera>;
