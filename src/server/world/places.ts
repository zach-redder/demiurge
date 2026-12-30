import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { entryTypes, entries, links, mapObjects, relationTypes, typeFields } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import type { Tx } from "./universe";

/** Being somewhere. What is in a place's cities or on its moons is there too. */
const inside = ["located_in", "orbits"], there = ["homeworld", "set_in", "holds_in", "calls_at"], DEPTH = 8;
export type Found = { entry: Brief; /** Where exactly, when it isn't the place itself */ through: { id: string; title: string } | null };

/** Everything the rest of the world says about a place. */
export async function placeView(db: Tx, universeId: string, id: string) {
  const rows = await db.select({ source: links.sourceId, target: links.targetId, relation: relationTypes.key, inverse: sql<boolean | null>`(${typeFields.options}->>'inverse')::boolean` })
    .from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).leftJoin(typeFields, eq(typeFields.id, links.fieldId))
    .where(and(eq(links.universeId, universeId), isNull(links.deletedAt), inArray(relationTypes.key, [...inside, ...there, "made_by", "map_of"])));
  const facts = Map.groupBy(rows.map((r) => (r.inverse ? { ...r, source: r.target, target: r.source } : r)), (r) => r.target), into = (x: string, keys: string[]) => (facts.get(x) ?? []).filter((f) => keys.includes(f.relation!)).map((f) => f.source);

  // Each thing is found by its shortest way in, so it's listed once and under the nearest place.
  const live = new Map((await briefs(db, new Set(rows.flatMap((r) => [r.source, r.target])))).map((b) => [b.id, b])), found = new Map<string, string>(), maps = new Map<string, string>(), take = (list: string[], from: string, to = found) => list.filter((x) => x !== id && live.has(x) && !to.has(x) && to.set(x, from));
  for (let edge = [id], n = 0; edge.length && n < DEPTH; n++) {
    for (const x of edge) { take(into(x, there), x); take(into(x, ["map_of"]), x, maps); }
    edge = edge.flatMap((x) => take(into(x, inside), x));
  }
  for (const maker of [...found.keys()]) take(into(maker, ["made_by"]), maker);

  const types = await db.select({ id: entryTypes.id, key: entryTypes.key, name: entryTypes.name, plural: entryTypes.plural, section: entryTypes.section, position: entryTypes.position }).from(entryTypes).where(eq(entryTypes.universeId, universeId));
  const list = (from: Map<string, string>): Found[] => [...from].map(([x, by]) => { const p = by === id ? undefined : live.get(by); return { entry: live.get(x)!, through: p ? { id: p.id, title: p.title } : null }; });
  const byType = Map.groupBy(list(found), (f) => f.entry.typeId);
  const groups = types.sort((a, b) => a.position - b.position).flatMap((t) => { const items = byType.get(t.id); return items && t.key !== "chart" ? [{ key: t.key, name: t.plural, section: t.section, items: items.sort((a, b) => Number(Boolean(a.through)) - Number(Boolean(b.through)) || a.entry.title.localeCompare(b.entry.title)) }] : []; });
  return { groups, maps: list(maps), lanes: await lanesOf(db, universeId, id) };
}
export type PlaceView = Awaited<ReturnType<typeof placeView>>;

/** Lanes on the universe map that run through a place, and the other places on them. */
async function lanesOf(db: Tx, universeId: string, id: string) {
  const all = await db.select({ id: mapObjects.id, entryId: mapObjects.entryId, shape: mapObjects.shape, points: mapObjects.points }).from(mapObjects).innerJoin(entries, eq(entries.id, mapObjects.entryId)).where(and(eq(mapObjects.universeId, universeId), isNull(mapObjects.deletedAt), isNull(entries.deletedAt), isNull(mapObjects.viewId)));
  const owner = new Map(all.map((o) => [o.id, o.entryId])), through = all.filter((o) => o.shape === "path").map((o) => ({ lane: o.entryId, stops: [...new Set(o.points.flatMap((p) => (p.on && owner.get(p.on)) || []))] })).filter((l) => l.stops.includes(id));
  const named = new Map((await briefs(db, through.flatMap((l) => [l.lane, ...l.stops]))).map((b) => [b.id, b]));
  return through.map((l) => ({ entry: named.get(l.lane)!, to: l.stops.flatMap((s) => (s !== id && named.get(s)) || []) }));
}
