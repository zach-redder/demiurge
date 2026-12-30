import { and, asc, eq, inArray, isNotNull, isNull, notInArray, or, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { WorldDate } from "@/lib/calendar";
import { emptyMap, type MapEntry, type MapObject, type Vec } from "@/lib/map";
import { placer } from "@/lib/space";
import { daysIn, type Call } from "@/lib/travel";
import type { Database } from "@/server/db";
import { assets, assetUses, entries, entryTypes, flags, links, mapLayers, mapObjects, mapStyles, mapViews, relationTypes, typeFields, universes } from "@/server/db/schema";
import { addLink, briefs, getEntry, removeLink, setLinkField } from "./entries";
import type { Change } from "./map-schemas";
import { getTypes, NotFound, relationByKey, type Tx } from "./universe";

type Row = typeof mapObjects.$inferSelect;
const objectOf = (r: Row): MapObject => ({ id: r.id, entryId: r.entryId, shape: r.shape, at: r.at, parentId: r.parentId, orbit: r.orbit, look: r.look, points: r.points, region: r.region, styleId: r.styleId, layers: r.layers, viewId: r.viewId, states: r.states });
export type Journey = { id: string; who: string[]; calls: Call[] };
export type Line = { id: string; stops: string[]; legs: number[]; every: number | null; loop: boolean; ships: { id: string; starts: WorldDate | null; ends: WorldDate | null }[] };
export type MapData = Awaited<ReturnType<typeof loadMap>>;

/** Everything the map draws, read once. */
export async function loadMap(db: Tx, universeId: string) {
  const mine = (t: { universeId: AnyPgColumn; deletedAt: AnyPgColumn }) => and(eq(t.universeId, universeId), isNull(t.deletedAt));
  const [rows, styles, layers, views, [universe], edges, people, fields] = await Promise.all([
    db.select({ object: mapObjects, entryGone: entries.deletedAt }).from(mapObjects).innerJoin(entries, eq(entries.id, mapObjects.entryId)).where(eq(mapObjects.universeId, universeId)).orderBy(asc(mapObjects.createdAt)),
    db.select().from(mapStyles).where(mine(mapStyles)).orderBy(asc(mapStyles.position), asc(mapStyles.createdAt)),
    db.select().from(mapLayers).where(mine(mapLayers)).orderBy(asc(mapLayers.position), asc(mapLayers.createdAt)),
    db.select().from(mapViews).where(mine(mapViews)).orderBy(asc(mapViews.position), asc(mapViews.createdAt)),
    db.select({ map: universes.map }).from(universes).where(eq(universes.id, universeId)),
    db.select({ id: links.id, source: links.sourceId, target: links.targetId, relation: relationTypes.key, origin: links.origin, starts: links.starts, ends: links.ends, inverse: sql<boolean | null>`(${typeFields.options}->>'inverse')::boolean`, field: typeFields.key, note: links.note, position: links.position })
      .from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).leftJoin(typeFields, eq(typeFields.id, links.fieldId))
      .where(and(eq(links.universeId, universeId), isNull(links.deletedAt), or(inArray(relationTypes.key, ["located_in", "orbits", "travels", "owns", "serves"]), inArray(typeFields.key, ["stops", "ships", "who", "home", "owner"]), eq(links.origin, "stop")))).orderBy(asc(links.position), asc(links.createdAt)),
    db.select({ id: entries.id, title: entries.title, typeId: entries.typeId, key: entryTypes.key, summary: entries.summary, accent: entries.accent, icon: entries.icon, imageId: entries.imageId, canon: entries.canon, times: entries.times, fields: entries.fields })
      .from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), or(inArray(entryTypes.key, ["ship", "journey", "line", "event"]), inArray(entries.id, db.select({ id: mapObjects.entryId }).from(mapObjects).where(and(eq(mapObjects.universeId, universeId), isNull(mapObjects.deletedAt))))))),
    db.select({ id: typeFields.id, key: typeFields.key, type: entryTypes.key }).from(typeFields).innerJoin(entryTypes, eq(entryTypes.id, typeFields.typeId)).where(and(eq(entryTypes.universeId, universeId), isNotNull(typeFields.key), inArray(entryTypes.key, ["ship", "line"]))),
  ]);
  const flagged = new Set((await db.select({ id: flags.entryId }).from(flags).innerJoin(entries, eq(entries.id, flags.entryId)).where(and(eq(entries.universeId, universeId), eq(flags.place, "map"), isNull(flags.deletedAt)))).map((f) => f.id));
  const live = rows.filter((r) => !r.entryGone && !r.object.deletedAt).map((r) => objectOf(r.object)), all = new Map(rows.map((r) => [r.object.id, objectOf(r.object)])), here = new Set(live.map((o) => o.id));
  // Something can still orbit a place that was taken away; that place is sent along as a spot with nothing on it.
  const ghosts = new Map<string, Pick<MapObject, "id" | "at" | "parentId" | "orbit">>();
  for (const o of live) for (let up = o.parentId; up && !here.has(up) && !ghosts.has(up);) { const g = all.get(up); if (!g) break; ghosts.set(up, { id: g.id, at: g.at, parentId: g.parentId, orbit: g.orbit }); up = g.parentId; }

  const byId = new Map(people.map((p) => [p.id, p])), of = (key: string) => people.filter((p) => p.key === key);
  const value = (p: (typeof people)[number], key: string) => { const f = fields.find((x) => x.type === p.key && x.key === key); return f ? p.fields[f.id] : undefined; };
  /** Links read the way they mean, whichever page they were made on. */
  const facts = edges.map((e) => (e.inverse ? { ...e, source: e.target, target: e.source, page: e.source } : { ...e, page: e.source }));
  const entry = (p: (typeof people)[number]): MapEntry => ({ id: p.id, title: p.title, typeId: p.typeId, summary: p.summary, accent: p.accent, icon: p.icon, imageId: p.imageId, canon: p.canon, times: p.times, flagged: flagged.has(p.id) });

  // A region holds whatever is located in it, and whatever is located in or orbits that.
  const inside = Map.groupBy(facts.filter((f) => f.relation === "located_in" || f.relation === "orbits"), (f) => f.target), members: Record<string, { id: string; direct: boolean }[]> = {}, placed = new Set(live.filter((o) => o.shape === "body").map((o) => o.entryId));
  for (const region of new Set(live.filter((o) => o.shape === "region").map((o) => o.entryId))) {
    const found = new Map<string, boolean>(), seen = new Set([region]);
    for (let edge = [region], first = true; edge.length; first = false) edge = edge.flatMap((x) => (inside.get(x) ?? []).flatMap((f) => { if (seen.has(f.source)) return []; seen.add(f.source); if (placed.has(f.source)) found.set(f.source, first); return [f.source]; }));
    members[region] = [...found].map(([id, direct]) => ({ id, direct }));
  }
  return {
    objects: live, ghosts: [...ghosts.values()], entries: people.map(entry), members, settings: { ...emptyMap, ...universe?.map },
    styles: styles.map((s) => ({ id: s.id, name: s.name, ...s.look })), layers: layers.map((l) => ({ id: l.id, name: l.name })), views: views.map((v) => ({ id: v.id, name: v.name, data: v.data })),
    ships: of("ship").map((s) => ({ id: s.id, role: String(value(s, "role") ?? ""), ownerIds: facts.filter((f) => f.relation === "owns" && f.target === s.id).map((f) => f.source), homeId: facts.find((f) => f.field === "home" && f.page === s.id)?.target ?? null })),
    journeys: of("journey").map((j): Journey => ({ id: j.id, who: facts.filter((f) => (f.relation === "travels" || f.field === "who") && f.target === j.id).map((f) => f.source), calls: edges.filter((e) => e.origin === "stop" && e.source === j.id).map((e) => ({ id: e.id, placeId: e.target, arrives: e.starts, leaves: e.ends, note: e.note })) })),
    lines: of("line").map((l): Line => ({
      id: l.id, stops: edges.filter((e) => e.source === l.id && e.field === "stops").map((e) => e.target), legs: daysIn(value(l, "legs")), every: Number(value(l, "every")) || null, loop: value(l, "route") === "In a loop",
      ships: facts.filter((f) => (f.relation === "serves" || f.field === "ships") && f.target === l.id).flatMap((f) => (byId.get(f.source)?.key === "ship" ? [{ id: f.source, starts: f.starts, ends: f.ends }] : [])),
    })),
    events: of("event").map((e) => ({ id: e.id, places: facts.filter((f) => f.relation === "located_in" && f.source === e.id).map((f) => f.target) })),
    owners: (await briefs(db, facts.filter((f) => f.relation === "owns" && byId.get(f.target)?.key === "ship").map((f) => f.source))).map((b) => ({ id: b.id, title: b.title })),
    people: (await briefs(db, facts.filter((f) => (f.relation === "travels" || f.field === "who")).map((f) => f.source))).map((b) => ({ id: b.id, title: b.title, typeId: b.typeId, accent: b.accent, icon: b.icon })),
  };
}

/* Drawing on the map says something about the pages, so it's written as links between them. */

/** Says it in the page's own fact when it has one for this, or else as a link by hand. */
async function connect(tx: Tx, universeId: string, sourceId: string, relationKey: string, targetId: string, replace = false) {
  if (sourceId === targetId) return;
  const source = await getEntry(tx, sourceId), target = await getEntry(tx, targetId);
  if (!source || !target) throw new NotFound();
  const relation = await relationByKey(tx, universeId, relationKey);
  const [known] = await tx.select({ id: links.id }).from(links).where(and(eq(links.sourceId, sourceId), eq(links.targetId, targetId), eq(links.relationTypeId, relation.id), isNull(links.deletedAt))).limit(1);
  if (known) return;
  const type = (await getTypes(tx, universeId)).find((t) => t.id === source.typeId);
  const field = type?.fields.find((f) => (f.kind === "link" || f.kind === "links") && f.options.relationTypeId === relation.id && !f.options.inverse && (!f.options.typeIds?.length || f.options.typeIds.includes(target.typeId)));
  const now = field ? await heldBy(tx, sourceId, field.id) : [];
  // A fact that holds one page and already says something else is left alone.
  if (field && (field.kind === "links" || replace || !now.length)) await setLinkField(tx, sourceId, source.version, field.id, field.kind === "links" ? [...now, targetId] : [targetId]);
  else await addLink(tx, { universeId, sourceId, targetId, relationTypeId: relation.id });
}
const heldBy = async (tx: Tx, sourceId: string, fieldId: string) =>
  (await tx.select({ id: links.targetId }).from(links).where(and(eq(links.sourceId, sourceId), eq(links.fieldId, fieldId), eq(links.origin, "field"), isNull(links.deletedAt))).orderBy(asc(links.position))).map((l) => l.id);
async function disconnect(tx: Tx, universeId: string, sourceId: string, relationKey: string, targetId: string) {
  const relation = await relationByKey(tx, universeId, relationKey);
  for (const l of await tx.select().from(links).where(and(eq(links.sourceId, sourceId), eq(links.targetId, targetId), eq(links.relationTypeId, relation.id), isNull(links.deletedAt)))) {
    if (l.origin === "manual") await removeLink(tx, l.id);
    else if (l.origin === "field" && l.fieldId) { const source = await getEntry(tx, sourceId); if (source) await setLinkField(tx, sourceId, source.version, l.fieldId, (await heldBy(tx, sourceId, l.fieldId)).filter((x) => x !== targetId)); }
  }
}

const entryIdsOn = async (tx: Tx, points: MapObject["points"]) => {
  const on = [...new Set(points.flatMap((p) => p.on ?? []))];
  if (!on.length) return [];
  const rows = await tx.select({ id: mapObjects.id, entryId: mapObjects.entryId }).from(mapObjects).innerJoin(entries, eq(entries.id, mapObjects.entryId)).where(and(inArray(mapObjects.id, on), isNull(entries.deletedAt)));
  return [...new Set(on.flatMap((id) => rows.find((r) => r.id === id)?.entryId ?? []))];
};
/** Writes what a change in placement means for the pages, comparing with what was there before. */
async function tell(tx: Tx, universeId: string, now: Row, before?: Row) {
  if (now.parentId && (now.parentId !== before?.parentId || Boolean(now.orbit) !== Boolean(before?.orbit) || now.entryId !== before?.entryId)) {
    const [parent] = await tx.select({ entryId: mapObjects.entryId }).from(mapObjects).where(eq(mapObjects.id, now.parentId));
    if (parent && (await getEntry(tx, parent.entryId))) await connect(tx, universeId, now.entryId, now.orbit ? "orbits" : "located_in", parent.entryId, Boolean(now.orbit));
  }
  if (now.shape === "path") {
    const type = await tx.select({ key: entryTypes.key }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(eq(entries.id, now.entryId));
    // The stops of lines and journeys are their own list, with an order and dates.
    if (type[0]?.key !== "line" && type[0]?.key !== "journey") {
      const old = before?.entryId === now.entryId ? await entryIdsOn(tx, before.points) : [], fresh = await entryIdsOn(tx, now.points);
      for (const id of fresh) if (!old.includes(id)) await connect(tx, universeId, now.entryId, "related", id);
      for (const id of old) if (!fresh.includes(id)) await disconnect(tx, universeId, now.entryId, "related", id);
    }
  }
  if (now.look.image !== before?.look.image || now.entryId !== before?.entryId) {
    for (const entryId of new Set([now.entryId, ...(before ? [before.entryId] : [])])) {
      await tx.delete(assetUses).where(and(eq(assetUses.entryId, entryId), eq(assetUses.place, "map")));
      const images = (await tx.select({ look: mapObjects.look }).from(mapObjects).where(and(eq(mapObjects.entryId, entryId), isNull(mapObjects.deletedAt)))).flatMap((o) => o.look.image ?? []);
      const real = images.length ? await tx.select({ id: assets.id }).from(assets).where(inArray(assets.id, images)) : [];
      if (real.length) await tx.insert(assetUses).values(real.map((a) => ({ assetId: a.id, entryId, place: "map" }))).onConflictDoNothing();
    }
  }
}

const lists = { style: mapStyles, layer: mapLayers, view: mapViews };
/** Makes one change. Everything it touches changes together or not at all. */
export async function changeMap(db: Database | Tx, universeId: string, c: Change) {
  return db.transaction(async (tx) => {
    const object = async (id: string) => { const [o] = await tx.select().from(mapObjects).where(and(eq(mapObjects.id, id), eq(mapObjects.universeId, universeId))).for("update"); if (!o) throw new NotFound("That place on the map"); return o; };
    switch (c.op) {
      case "object.add": {
        const { op: _, ...row } = c;
        if (!(await getEntry(tx, c.entryId))) throw new NotFound();
        // Sent twice after a dropped connection, it's still one object.
        const [now] = await tx.insert(mapObjects).values({ ...row, universeId }).onConflictDoUpdate({ target: mapObjects.id, set: { ...row, deletedAt: null }, setWhere: eq(mapObjects.universeId, universeId) }).returning();
        if (!now) throw new NotFound("That place on the map");
        return tell(tx, universeId, now);
      }
      case "object.save": {
        const before = await object(c.id);
        if (c.patch.entryId && !(await getEntry(tx, c.patch.entryId))) throw new NotFound();
        if (!Object.keys(c.patch).length) return;
        const [now] = await tx.update(mapObjects).set(c.patch).where(eq(mapObjects.id, c.id)).returning();
        return tell(tx, universeId, now, before);
      }
      case "object.remove": await tx.update(mapObjects).set({ deletedAt: new Date() }).where(and(eq(mapObjects.universeId, universeId), inArray(mapObjects.id, c.ids), isNull(mapObjects.deletedAt))); return;
      case "object.restore": await tx.update(mapObjects).set({ deletedAt: null }).where(and(eq(mapObjects.universeId, universeId), inArray(mapObjects.id, c.ids))); return;
      case "member": return c.on ? connect(tx, universeId, c.entryId, "located_in", c.regionId) : disconnect(tx, universeId, c.entryId, "located_in", c.regionId);
      case "style.put": case "layer.put": case "view.put": {
        const table = lists[c.op.split(".")[0] as keyof typeof lists], { op: _, id, position, ...row } = c;
        const [{ n }] = await tx.select({ n: sql<number>`coalesce(max(${table.position}), -1)::int + 1` }).from(table).where(eq(table.universeId, universeId));
        await tx.insert(table).values({ id, universeId, ...row, position: position ?? n } as never).onConflictDoUpdate({ target: table.id, set: { ...row, ...(position === undefined ? {} : { position }), deletedAt: null } as never, setWhere: eq(table.universeId, universeId) });
        return;
      }
      case "style.remove": case "layer.remove": case "view.remove": case "style.restore": case "layer.restore": case "view.restore": {
        const [kind, what] = c.op.split(".") as [keyof typeof lists, string], table = lists[kind];
        await tx.update(table).set({ deletedAt: what === "remove" ? new Date() : null } as never).where(and(eq(table.id, c.id), eq(table.universeId, universeId)));
        return;
      }
      case "settings": {
        const [u] = await tx.select({ map: universes.map }).from(universes).where(eq(universes.id, universeId)).for("update");
        await tx.update(universes).set({ map: { ...emptyMap, ...u?.map, ...(c.guides ? { guides: c.guides } : {}), ...(c.stops ? { stops: c.stops } : {}) } }).where(eq(universes.id, universeId));
        return;
      }
      case "type.look": await tx.update(entryTypes).set({ mapLook: c.look }).where(and(eq(entryTypes.id, c.typeId), eq(entryTypes.universeId, universeId))); return;
      case "call.put": {
        if ((await briefs(tx, [c.journeyId, c.placeId])).length < 2) throw new NotFound();
        const row = { sourceId: c.journeyId, targetId: c.placeId, starts: c.arrives, ends: c.leaves, note: c.note, position: c.position };
        await tx.insert(links).values({ id: c.id, universeId, relationTypeId: (await relationByKey(tx, universeId, "calls_at")).id, origin: "stop", ...row }).onConflictDoUpdate({ target: links.id, set: { ...row, deletedAt: null }, setWhere: and(eq(links.origin, "stop"), eq(links.universeId, universeId)) });
        return;
      }
      case "call.remove": case "call.restore": await tx.update(links).set({ deletedAt: c.op === "call.remove" ? new Date() : null }).where(and(eq(links.id, c.id), eq(links.origin, "stop"), eq(links.universeId, universeId))); return;
    }
  });
}

/** Before pages are deleted for good: their objects go, and whatever depended on one stays where it was. */
export async function purgeFromMap(tx: Tx, entryIds: string[]) {
  const going = await tx.select().from(mapObjects).where(inArray(mapObjects.entryId, entryIds));
  if (!going.length) return;
  const ids = going.map((o) => o.id), universeId = going[0].universeId, rest = await tx.select().from(mapObjects).where(and(eq(mapObjects.universeId, universeId), notInArray(mapObjects.id, ids)));
  const at = placer([...rest, ...going]).place(0);
  for (const o of rest) {
    const orphan = o.parentId !== null && ids.includes(o.parentId), cut = o.points.some((p) => p.on && ids.includes(p.on));
    if (!orphan && !cut) continue;
    await tx.update(mapObjects).set({
      ...(orphan ? { parentId: null, at: (o.orbit ? at.get(o.parentId!) : at.get(o.id)) as Vec } : {}),
      ...(cut ? { points: o.points.map((p) => (p.on && ids.includes(p.on) ? { id: p.id, at: at.get(p.on) ?? p.at } : p)) } : {}),
    }).where(eq(mapObjects.id, o.id));
  }
  await tx.delete(mapObjects).where(inArray(mapObjects.id, ids));
}

/** A small flat chart around one page, for its own page. Null when it isn't on the map. */
/** The objects that stand for a page. */
export const placesOf = async (db: Tx, entryId: string) => (await db.select({ id: mapObjects.id }).from(mapObjects).where(and(eq(mapObjects.entryId, entryId), isNull(mapObjects.deletedAt)))).map((o) => o.id);
export async function miniMap(db: Tx, universeId: string, entryId: string) {
  const rows = await db.select({ object: mapObjects, title: entries.title, accent: entries.accent, typeAccent: entryTypes.accent, gone: entries.deletedAt, typeLook: entryTypes.mapLook }).from(mapObjects)
    .innerJoin(entries, eq(entries.id, mapObjects.entryId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(mapObjects.universeId, universeId), isNull(mapObjects.viewId)));
  const live = rows.filter((r) => !r.gone && !r.object.deletedAt), mine = live.filter((r) => r.object.entryId === entryId);
  if (!mine.length) return null;
  const at = placer(rows.map((r) => r.object)).place(0), spot = (id: string) => at.get(id)!, points = (r: (typeof rows)[number]) => r.object.points.map((p) => (p.on ? at.get(p.on) : undefined) ?? p.at);
  const bodies = live.filter((r) => r.object.shape === "body"), focus = mine.flatMap((r) => (r.object.shape === "path" ? points(r) : r.object.shape === "region" ? r.object.region?.blobs.map((b) => b.at) ?? [] : [spot(r.object.id)]));
  const center: Vec = focus.length ? [0, 1, 2].map((i) => focus.reduce((n, p) => n + p[i], 0) / focus.length) as Vec : [0, 0, 0], flat = (p: Vec) => Math.hypot(p[0] - center[0], p[2] - center[2]);
  // Wide enough to show the page and its dozen nearest neighbours.
  const reach = Math.max(2, ...focus.map(flat), bodies.map((b) => flat(spot(b.object.id))).sort((a, b) => a - b)[12] ?? Math.max(0, ...bodies.map((b) => flat(spot(b.object.id))))) * 1.15;
  const put = (p: Vec): [number, number] => [(p[0] - center[0]) / reach, (p[2] - center[2]) / reach];
  return {
    dots: bodies.filter((b) => flat(spot(b.object.id)) <= reach * 1.4).slice(0, 300).map((b) => ({ id: b.object.entryId, title: b.title, mine: b.object.entryId === entryId, at: put(spot(b.object.id)), accent: b.accent ?? b.typeAccent, size: b.object.look.size ?? b.typeLook?.size ?? 1 })),
    lines: live.filter((r) => r.object.shape === "path" && r.object.points.length > 1).slice(0, 200).map((r) => ({ id: r.object.id, mine: r.object.entryId === entryId, points: points(r).map(put), accent: r.accent ?? r.typeAccent })),
  };
}
export type MiniMap = NonNullable<Awaited<ReturnType<typeof miniMap>>>;
