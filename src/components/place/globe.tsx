"use client";

import { ArrowSquareOutIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MapScene } from "@/components/map/scene";
import { useWorld } from "@/components/world/context";
import { call } from "@/lib/api";
import { compose, type Kinds } from "@/lib/compose";
import { openView, type MapObject } from "@/lib/map";
import { closeUp } from "@/lib/globe";
import type { MapData } from "@/server/world/map";

const none = () => {};
/** A place as it looks on the universe map, with whatever goes round it. */
export default function Globe({ id, title }: { id: string; title: string }) {
  const { types, calendar } = useWorld(), [data, setData] = useState<MapData | null>(null), [scene, setScene] = useState<MapScene | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => { const stop = new AbortController(); call<MapData>("/api/map", { signal: stop.signal }).then(setData, () => { if (!stop.signal.aborted) setFailed(true); }); return () => stop.abort(); }, []);
  const near = useMemo(() => (data ? closeUp(data, id) : null), [data, id]);
  const model = useMemo(() => { const kinds: Kinds = new Map(types.map((t) => [t.id, { key: t.key ?? "", mapLook: t.mapLook, accent: t.accent }])); return near && compose(near.data, kinds, calendar, openView, null, null); }, [near, types, calendar]);
  const mount = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    let made: MapScene; try { made = new MapScene(el, { hover: none, click: none, double: none, drag: none, handle: none, camera: none }); } catch { setFailed(true); return; }
    made.quiet(); setScene(made); return () => { setScene(null); made.dispose(); };
  }, []);
  useEffect(() => {
    if (!scene || !model || !near) return;
    const all = new Map<string, Pick<MapObject, "parentId" | "orbit">>(near.data.objects.map((o) => [o.id, o]));
    scene.setParents(new Map([...all].map(([x, o]) => [x, o.parentId]))); scene.show(model, all);
    const r = Math.max(near.reach, ...model.bodies.map((b) => b.look.size * (b.look.rings ? 1.4 : 0.8))) * 2.6; scene.setCamera({ from: [r * 0.3, r * 0.4, r], to: [0, 0, 0] }, false);
  }, [scene, model, near]);
  if (failed || (near && !near.data.objects.length)) return null;
  const others = model?.bodies.filter((b) => b.entryId !== id).map((b) => b.label) ?? [];
  return (
    <section aria-label="In space" className="relative h-list overflow-hidden rounded-card border bg-canvas shadow-lit">
      <div ref={mount} role="img" aria-label={`${title || "This place"} in space${others.length ? `, with ${others.join(", ")}` : ""}`} className="absolute inset-0" />
      <Link href={`/map?e=${id}`} className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-control border bg-panel px-3 py-2 text-ui-sm text-muted shadow-lit transition-colors hover:text-brass max-md:min-h-touch"><ArrowSquareOutIcon aria-hidden className="size-4" />Open on the map</Link>
    </section>
  );
}
