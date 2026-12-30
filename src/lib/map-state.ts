import type { Look, MapObject } from "./map";
import type { MapData } from "@/server/world/map";
import type { Change } from "@/server/world/map-schemas";

/** The map as this window sees it: what the server sent, what has changed since, and what was taken away and can come back. */
type Named = "styles" | "layers" | "views";
type JourneyCall = MapData["journeys"][number]["calls"][number];
export type MapState = MapData & { looks: Record<string, Partial<Look> | null>; gone: { objects: MapObject[]; styles: MapData["styles"]; layers: MapData["layers"]; views: MapData["views"]; calls: { journeyId: string; call: JourneyCall }[] } };
export const stateOf = (data: MapData): MapState => ({ ...data, looks: {}, gone: { objects: [], styles: [], layers: [], views: [], calls: [] } });
type Op = Change["op"];
const listOf = (op: Op) => `${op.split(".")[0]}s` as Named;

const swap = <T extends { id: string }>(list: T[], row: T): T[] => (list.some((x) => x.id === row.id) ? list.map((x) => (x.id === row.id ? row : x)) : [...list, row]);
export const newObject = (id: string, entryId: string, more: Partial<MapObject> = {}): MapObject => ({ id, entryId, shape: "body", at: [0, 0, 0], parentId: null, orbit: null, look: {}, points: [], region: null, styleId: null, layers: [], viewId: null, states: {}, ...more });
const rowOf = (c: Extract<Change, { op: "style.put" | "layer.put" | "view.put" }>) => (c.op === "style.put" ? { id: c.id, name: c.name, ...c.look } : c.op === "view.put" ? { id: c.id, name: c.name, data: c.data } : { id: c.id, name: c.name });

/** What a change does to the map, without waiting for the server. */
export function apply(s: MapState, c: Change): MapState {
  switch (c.op) {
    case "object.add": { const { op: _, id, entryId, ...more } = c; return { ...s, objects: swap(s.objects, newObject(id, entryId, more as Partial<MapObject>)), gone: { ...s.gone, objects: s.gone.objects.filter((o) => o.id !== id) } }; }
    case "object.save": return { ...s, objects: s.objects.map((o) => (o.id === c.id ? ({ ...o, ...c.patch } as MapObject) : o)) };
    case "object.remove": {
      const going = s.objects.filter((o) => c.ids.includes(o.id));
      // What hung on it stays where it was.
      return { ...s, objects: s.objects.filter((o) => !c.ids.includes(o.id)), ghosts: [...s.ghosts.filter((g) => !c.ids.includes(g.id)), ...going.map(({ id, at, parentId, orbit }) => ({ id, at, parentId, orbit }))], gone: { ...s.gone, objects: [...s.gone.objects.filter((o) => !c.ids.includes(o.id)), ...going] } };
    }
    case "object.restore": { const back = s.gone.objects.filter((o) => c.ids.includes(o.id)); return { ...s, objects: [...s.objects, ...back], ghosts: s.ghosts.filter((g) => !c.ids.includes(g.id)), gone: { ...s.gone, objects: s.gone.objects.filter((o) => !c.ids.includes(o.id)) } }; }
    case "member": { const now = (s.members[c.regionId] ?? []).filter((m) => m.id !== c.entryId); return { ...s, members: { ...s.members, [c.regionId]: c.on ? [...now, { id: c.entryId, direct: true }] : now } }; }
    case "style.put": case "layer.put": case "view.put": { const key = listOf(c.op); return { ...s, [key]: swap(s[key] as { id: string }[], rowOf(c)) }; }
    case "style.remove": case "layer.remove": case "view.remove": { const key = listOf(c.op), list = s[key] as { id: string }[]; return { ...s, [key]: list.filter((x) => x.id !== c.id), gone: { ...s.gone, [key]: [...(s.gone[key] as { id: string }[]), ...list.filter((x) => x.id === c.id)] } }; }
    case "style.restore": case "layer.restore": case "view.restore": { const key = listOf(c.op), list = s.gone[key] as { id: string }[]; return { ...s, [key]: [...(s[key] as { id: string }[]), ...list.filter((x) => x.id === c.id)], gone: { ...s.gone, [key]: list.filter((x) => x.id !== c.id) } }; }
    case "settings": return { ...s, settings: { guides: c.guides ?? s.settings.guides, stops: c.stops ?? s.settings.stops } };
    case "type.look": return { ...s, looks: { ...s.looks, [c.typeId]: c.look as Partial<Look> | null } };
    case "call.put": {
      const call: JourneyCall = { id: c.id, placeId: c.placeId, arrives: c.arrives, leaves: c.leaves, note: c.note };
      return { ...s, journeys: s.journeys.map((j) => { if (j.id !== c.journeyId) return j; const rest = j.calls.filter((x) => x.id !== c.id); return { ...j, calls: [...rest.slice(0, c.position), call, ...rest.slice(c.position)] }; }) };
    }
    case "call.remove": { const j = s.journeys.find((x) => x.calls.some((y) => y.id === c.id)), call = j?.calls.find((x) => x.id === c.id); return j && call ? { ...s, journeys: s.journeys.map((x) => (x === j ? { ...j, calls: j.calls.filter((y) => y !== call) } : x)), gone: { ...s.gone, calls: [...s.gone.calls, { journeyId: j.id, call }] } } : s; }
    case "call.restore": { const back = s.gone.calls.find((x) => x.call.id === c.id); return back ? { ...s, journeys: s.journeys.map((j) => (j.id === back.journeyId ? { ...j, calls: [...j.calls, back.call] } : j)), gone: { ...s.gone, calls: s.gone.calls.filter((x) => x !== back) } } : s; }
  }
}

/** The change that takes another one back, worked out before it is made. Null when there is nothing to take back. */
export function undoOf(s: MapState, c: Change, typeLook: (typeId: string) => Partial<Look> | null): Change | null {
  switch (c.op) {
    case "object.add": return { op: "object.remove", ids: [c.id] };
    case "object.save": { const o = s.objects.find((x) => x.id === c.id); return o ? ({ op: "object.save", id: c.id, patch: Object.fromEntries(Object.keys(c.patch).map((k) => [k, o[k as keyof MapObject]])) } as Change) : null; }
    case "object.remove": return { op: "object.restore", ids: c.ids };
    case "object.restore": return { op: "object.remove", ids: c.ids };
    case "member": return { ...c, on: !c.on };
    case "style.put": { const old = s.styles.find((x) => x.id === c.id); if (!old) return { op: "style.remove", id: c.id }; const { id, name, ...look } = old; return { op: "style.put", id, name, look }; }
    case "layer.put": { const old = s.layers.find((x) => x.id === c.id); return old ? { op: "layer.put", ...old } : { op: "layer.remove", id: c.id }; }
    case "view.put": { const old = s.views.find((x) => x.id === c.id); return old ? { op: "view.put", ...old } : { op: "view.remove", id: c.id }; }
    case "style.remove": case "layer.remove": case "view.remove": return { op: c.op.replace("remove", "restore") as "style.restore", id: c.id };
    case "style.restore": case "layer.restore": case "view.restore": return { op: c.op.replace("restore", "remove") as "style.remove", id: c.id };
    case "settings": return { op: "settings", ...(c.guides ? { guides: s.settings.guides } : {}), ...(c.stops ? { stops: s.settings.stops } : {}) };
    case "type.look": return { op: "type.look", typeId: c.typeId, look: c.typeId in s.looks ? s.looks[c.typeId] : typeLook(c.typeId) };
    case "call.put": { const j = s.journeys.find((x) => x.id === c.journeyId), at = j?.calls.findIndex((x) => x.id === c.id) ?? -1; if (!j || at < 0) return { op: "call.remove", id: c.id }; const { note = "", ...call } = j.calls[at]; return { op: "call.put", journeyId: j.id, position: at, note, ...call }; }
    case "call.remove": return { op: "call.restore", id: c.id };
    case "call.restore": return { op: "call.remove", id: c.id };
  }
}

/** Which thing a change is about, so quick changes to the same thing travel and undo together. */
export const subjectOf = (c: Change) => (c.op === "object.save" ? `save:${c.id}:${Object.keys(c.patch).sort().join()}` : c.op.endsWith(".put") && "id" in c ? `${c.op}:${c.id}` : c.op === "settings" ? `settings:${c.guides ? "g" : ""}${c.stops ? "s" : ""}` : c.op === "type.look" ? `look:${c.typeId}` : null);
/** Adds a change to those waiting. One that only repeats the last is folded into it. */
export function enqueue(queue: Change[], c: Change, /** The first one is on its way and can't change any more */ sending = false): Change[] {
  const last = queue.at(-1), free = queue.length > (sending ? 1 : 0);
  if (free && last?.op === "object.save" && c.op === "object.save" && last.id === c.id) return [...queue.slice(0, -1), { ...last, patch: { ...last.patch, ...c.patch } }];
  if (free && last?.op === "object.add" && c.op === "object.save" && last.id === c.id) return [...queue.slice(0, -1), { ...last, ...c.patch } as Change];
  const subject = subjectOf(c);
  if (free && last && subject && c.op !== "object.save" && subjectOf(last) === subject) return [...queue.slice(0, -1), c];
  return [...queue, c];
}
/** Whether a change also writes links, which the server works out. */
export const writesLinks = (c: Change) => c.op === "member" || c.op.startsWith("call.") || c.op === "object.add" || c.op === "object.restore" || c.op === "object.remove" || (c.op === "object.save" && ["parentId", "points", "entryId", "orbit"].some((k) => k in c.patch));
