"use client";

import { CornersOutIcon, DownloadSimpleIcon, MinusIcon, PencilSimpleIcon, PlusIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Popover, Tooltip } from "@/components/ui/overlays";
import { useWorld, type Brief } from "@/components/world/context";
import { BriefPreview } from "@/components/world/entry-link";
import type { Drawing, Pin } from "@/lib/chart";
import { ChartArt, type PinLooks } from "./art";
import { useCamera } from "./camera";
import { ExportMap } from "./export-map";

export function usePinLooks(pages: Iterable<Brief>): PinLooks {
  const { lookOf } = useWorld();
  return useMemo(() => new Map([...pages].map((p) => [p.id, { title: p.title, accent: lookOf(p).accent }])), [pages, lookOf]);
}

/** A map on its page: look around, and choose a pin to see what's there. */
export function ChartViewer({ id, d, pages, title }: { id: string; d: Drawing; pages: Brief[]; title: string }) {
  const [svg, setSvg] = useState<SVGSVGElement | null>(null), cam = useCamera(d.size, svg, { wheel: "ctrl" }), pins = usePinLooks(pages), byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]), [taking, setTaking] = useState(false);
  const wrap = useCallback((pin: Pin, art: ReactNode) => { const page = byId.get(pin.entryId); return page ? <Popover trigger={<g role="button" tabIndex={0} aria-label={page.title || "Untitled"} className="cursor-pointer outline-none focus-visible:opacity-70" onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.dispatchEvent(new MouseEvent("click", { bubbles: true })); } }}>{art}</g>}><BriefPreview entry={page} /><Button asChild size="sm" look="primary" className="mt-3"><Link href={`/e/${page.id}`}>Open the page</Link></Button></Popover> : art; }, [byId]);
  const held = useRef(new Map<number, [number, number]>()), [moving, setMoving] = useState(false);
  const reach = (list: [number, number][]) => Math.hypot(list[0][0] - list[1][0], list[0][1] - list[1][1]);
  return (
    <section aria-label="The map" className="overflow-hidden rounded-card border bg-canvas shadow-lit">
      {/* A finger scrolls the page until the map is zoomed in, so nobody gets stuck on it. */}
      <svg ref={setSvg} viewBox={cam.viewBox} role="group" aria-label={title || "Untitled map"} style={{ aspectRatio: `${d.size[0]} / ${d.size[1]}` }} className={cx("block max-h-graph w-full select-none", cam.moved ? "touch-none" : "touch-pan-y", cam.moved && (moving ? "cursor-grabbing" : "cursor-grab"))}
        onPointerDown={(e) => { if (e.target instanceof Element && e.target.closest("[role=button]")) return; held.current.set(e.pointerId, [e.clientX, e.clientY]); }}
        onPointerMove={(e) => {
          const last = held.current.get(e.pointerId); if (!last) return;
          if (held.current.size === 2) { const before = reach([...held.current.values()]); held.current.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...held.current.values()]; if (before) cam.zoomAt(reach([a, b]) / before, cam.inside({ clientX: (a[0] + b[0]) / 2, clientY: (a[1] + b[1]) / 2 })); return; }
          if (!cam.moved) return;
          if (!moving) { setMoving(true); e.currentTarget.setPointerCapture(e.pointerId); }
          cam.pan(e.clientX - last[0], e.clientY - last[1]); held.current.set(e.pointerId, [e.clientX, e.clientY]);
        }}
        onPointerUp={(e) => { held.current.delete(e.pointerId); setMoving(false); }} onPointerCancel={(e) => { held.current.delete(e.pointerId); setMoving(false); }}>
        <ChartArt d={d} pins={pins} wrap={wrap} />
      </svg>
      <div className="flex flex-wrap items-center gap-1 border-t bg-panel p-1">
        <Button asChild look="primary" size="sm" className="ml-1"><Link href={`/e/${id}/draw`}><PencilSimpleIcon aria-hidden className="size-4" />Edit the map</Link></Button>
        <div role="toolbar" aria-label="Look around" className="ml-auto flex">
          <Tooltip label="Zoom out"><IconButton label="Zoom out" onClick={() => cam.zoomAt(1 / 1.4)}><MinusIcon /></IconButton></Tooltip>
          <Tooltip label="Zoom in"><IconButton label="Zoom in" onClick={() => cam.zoomAt(1.4)}><PlusIcon /></IconButton></Tooltip>
          <Tooltip label="Show all of it"><IconButton label="Show all of it" disabled={!cam.moved} onClick={cam.fit}><CornersOutIcon /></IconButton></Tooltip>
          <Tooltip label="Export"><IconButton label="Export the map" onClick={() => setTaking(true)}><DownloadSimpleIcon /></IconButton></Tooltip>
        </div>
      </div>
      {taking && <ExportMap svg={svg} size={d.size} title={title} onClose={() => setTaking(false)} />}
    </section>
  );
}
