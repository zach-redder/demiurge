"use client";

import { MapTrifoldIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { StopsEditor } from "@/components/map/stops-editor";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Dialog } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { PagePicker } from "@/components/world/page-picker";
import { call, messageOf } from "@/lib/api";
import type { EntryLink } from "@/server/world/entries";
import type { MiniMap as MiniMapData } from "@/server/world/map";
import type { Change } from "@/server/world/map-schemas";

export const changeMap = (c: Change) => call("/api/map", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) });
const VIEW = 120, spot = (n: number) => (n * VIEW).toFixed(1);

/** Where this page is, seen from above, with what lies around it. */
export function MiniMap({ data, id, title }: { data: MiniMapData; id: string; title: string }) {
  const near = data.dots.filter((d) => !d.mine);
  return (
    <section aria-label="On the map" className="overflow-hidden rounded-card border bg-panel shadow-lit">
      <Link href={`/map?e=${id}`} className="group block">
        <svg viewBox={`${-VIEW} ${-VIEW * 0.6} ${VIEW * 2} ${VIEW * 1.2}`} role="img" aria-label={`${title || "This page"} on the map${near.length ? `, near ${near.slice(0, 5).map((d) => d.title).join(", ")}` : ""}`} className="block w-full bg-canvas">
          {data.lines.map((l) => <polyline key={l.id} data-accent={l.accent} points={l.points.map(([x, y]) => `${spot(x)},${spot(y)}`).join(" ")} fill="none" vectorEffect="non-scaling-stroke" className={cx("stroke-accent", !l.mine && "opacity-40")} strokeWidth={l.mine ? 2 : 1} />)}
          {near.map((d) => <circle key={d.id} data-accent={d.accent} cx={spot(d.at[0])} cy={spot(d.at[1])} r={Math.min(4, 1 + d.size)} className="fill-accent opacity-60" />)}
          {data.dots.filter((d) => d.mine).map((d) => <g key={d.id} data-accent={d.accent}><circle cx={spot(d.at[0])} cy={spot(d.at[1])} r="9" fill="none" className="stroke-brass" /><circle cx={spot(d.at[0])} cy={spot(d.at[1])} r="4" className="fill-accent" /></g>)}
        </svg>
        <span className="flex items-center gap-2 border-t px-4 py-2 text-ui-sm text-muted transition-colors group-hover:text-brass"><MapTrifoldIcon aria-hidden className="size-4" />See it on the map</span>
      </Link>
    </section>
  );
}

/** The stops of a journey, on its own page. */
export function JourneyStops({ id, links }: { id: string; links: EntryLink[] }) {
  const router = useRouter(), toast = useToast(), calls = links.filter((l) => l.outgoing && l.origin === "stop").map((l) => ({ id: l.id, placeId: l.entry.id, title: l.entry.title, arrives: l.starts, leaves: l.ends, note: l.note }));
  const send = async (list: Change[]) => { try { for (const c of list) await changeMap(c); } catch (e) { toast({ title: "The stops weren’t saved", description: messageOf(e), error: true }); } router.refresh(); };
  return (
    <section aria-labelledby="stops" className="mb-8">
      <h2 id="stops" className="mb-4 font-display text-section font-semibold">Stops</h2>
      <StopsEditor calls={calls} onPut={(list) => void send(list.map(({ call: { title: _, note = "", ...c }, position }) => ({ op: "call.put", journeyId: id, position, note, ...c })))}
        onRemove={(x) => { void send([{ op: "call.remove", id: x }]); toast({ title: "Stop removed", action: { label: "Undo", onClick: () => void send([{ op: "call.restore", id: x }]) } }); }} />
    </section>
  );
}

/** Asks what happens to a page's place on the map before the page goes to the trash. */
export function TrashQuestion({ title, places, id, onClose, onTrash }: { title: string; places: string[]; id: string; onClose: () => void; onTrash: (before?: () => Promise<unknown>) => void }) {
  const [picking, setPicking] = useState(false);
  return (
    <>
      <Dialog open={!picking} onOpenChange={(o) => { if (!o) onClose(); }} title={`${title || "This page"} is on the map`} description="Choose what happens to its place when the page goes to the trash. If you restore the page, a place that was taken off comes back too."
        footer={<><Button onClick={() => setPicking(true)}>Give its place to another page</Button><Button look="danger" onClick={() => { onClose(); onTrash(); }}>Take it off the map</Button></>}>{null}</Dialog>
      <PagePicker open={picking} onOpenChange={(o) => { if (!o) onClose(); }} title="Page that takes its place" exclude={[id]} onPick={(p) => { onClose(); onTrash(async () => { for (const place of places) await changeMap({ op: "object.save", id: place, patch: { entryId: p.id } }); }); }} />
    </>
  );
}
