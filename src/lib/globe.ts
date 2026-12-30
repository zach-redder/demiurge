import type { MapData } from "@/server/world/map";

/** Only a page's own object and what goes round it, with that object at the middle and standing still. */
export function closeUp(data: MapData, entryId: string): { data: MapData; reach: number } {
  const root = data.objects.find((o) => o.shape === "body" && o.entryId === entryId && !o.viewId), kept = new Map<string, { far: number }>(), objects: MapData["objects"] = [];
  if (root) {
    kept.set(root.id, { far: 0 }); objects.push({ ...root, at: [0, 0, 0], parentId: null, orbit: null, states: {} });
    for (let edge = [root.id]; edge.length;) edge = data.objects.filter((o) => o.shape === "body" && !o.viewId && o.parentId && edge.includes(o.parentId) && !kept.has(o.id)).map((o) => { const out = o.orbit ? o.orbit.radius * (1 + (o.orbit.stretch ?? 0)) : Math.hypot(...o.at); kept.set(o.id, { far: kept.get(o.parentId!)!.far + out }); objects.push(o); return o.id; });
  }
  return { data: { ...data, objects, ghosts: [], ships: [], journeys: [], lines: [], events: [], settings: { ...data.settings, guides: [] } }, reach: Math.max(0, ...[...kept.values()].map((k) => k.far)) };
}
