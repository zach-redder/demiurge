import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openView } from "@/lib/map";
import { entryTypes, links, mapObjects, mapStyles, relationTypes, typeFields, universes } from "@/server/db/schema";
import { createEntry, getEntry, linksOf, mergeInto, purge, restoreFromTrash, saveEntry, setLinkField, trashEntries } from "@/server/world/entries";
import { exportFiles } from "@/server/world/export";
import { changeMap, loadMap, miniMap } from "@/server/world/map";
import { change, type Change } from "@/server/world/map-schemas";
import { getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, universeId: string, types: EntryType[];
beforeAll(async () => { t = await freshDatabase(); universeId = (await getUniverse(t.db)).id; types = await getTypes(t.db, universeId); });
afterAll(() => t.pool.end());

const uuid = () => crypto.randomUUID(), type = (key: string) => types.find((x) => x.key === key)!;
const page = async (key: string, title: string) => (await createEntry(t.db, { universeId, typeId: type(key).id, title })).id;
const go = (c: Change) => changeMap(t.db, universeId, change.parse(c)), load = () => loadMap(t.db, universeId);
type Extra = Partial<Omit<Extract<Change, { op: "object.add" }>, "op" | "id" | "entryId">>;
const put = async (entryId: string, extra: Extra = {}) => { const id = uuid(); await go({ op: "object.add", id, entryId, shape: "body", at: [0, 0, 0], ...extra }); return id; };
const linked = async (id: string) => (await linksOf(t.db, id)).filter((l) => l.outgoing).map((l) => `${l.relation} ${l.entry.title}`).sort();
const fact = async (id: string, key: string, label: string, ...to: string[]) => setLinkField(t.db, id, (await getEntry(t.db, id))!.version, type(key).fields.find((f) => f.label === label || f.key === label)!.id, to);

describe("a universe", () => {
  it("starts with path styles and a look for each kind of place", async () => {
    const m = await load();
    expect(m.styles).toHaveLength(8);
    expect(type("world").mapLook).toMatchObject({ kind: "planet" });
    expect(type("journey").fields.map((f) => f.key)).toContain("who");
  });
  it("gains them once when it was made before the map", async () => {
    const old = await freshDatabase("old");
    try {
      const u = await getUniverse(old.db);
      await old.db.delete(mapStyles); await old.db.update(entryTypes).set({ mapLook: null }); await old.db.delete(entryTypes).where(eq(entryTypes.key, "journey"));
      await old.db.delete(typeFields).where(eq(typeFields.key, "legs")); await old.db.delete(relationTypes).where(eq(relationTypes.key, "calls_at"));
      await old.db.update(typeFields).set({ key: null }).where(eq(typeFields.key, "joins"));
      await old.db.update(universes).set({ starterVersion: 2 });
      await Promise.all([getUniverse(old.db), getUniverse(old.db)]);
      const now = await getTypes(old.db, u.id);
      expect((await loadMap(old.db, u.id)).styles).toHaveLength(8);
      expect(now.find((x) => x.key === "moon")!.mapLook).toMatchObject({ kind: "moon" });
      expect(now.filter((x) => x.key === "journey")).toHaveLength(1);
      expect(now.find((x) => x.key === "line")!.fields.filter((f) => f.key === "legs")).toHaveLength(1);
      expect(now.find((x) => x.key === "path")!.fields.filter((f) => f.label === "Joins").map((f) => f.key)).toEqual(["joins"]);
    } finally { await old.pool.end(); }
  });
});

describe("placing", () => {
  it("adds the same object only once, however often it's sent", async () => {
    const e = await page("world", "Once"), c = { op: "object.add" as const, id: uuid(), entryId: e, shape: "body" as const, at: [1, 2, 3] as [number, number, number] };
    await go(c); await go(c);
    expect((await load()).objects.filter((o) => o.entryId === e)).toMatchObject([{ id: c.id, at: [1, 2, 3], look: {} }]);
  });
  it("makes a moon's page say what it orbits, and follows it to another world", async () => {
    const [a, b, moon] = [await page("world", "A"), await page("world", "B"), await page("moon", "M")], [oa, ob] = [await put(a), await put(b)], orbit = { radius: 3, tilt: 10, speed: 1, phase: 0 };
    const om = await put(moon, { parentId: oa, orbit });
    expect(await linked(moon)).toEqual(["orbits A"]);
    await go({ op: "object.save", id: om, patch: { parentId: ob } });
    expect(await linked(moon)).toEqual(["orbits B"]);
  });
  it("links what is attached, without overwriting where the page already says it is", async () => {
    const [reach, w, gate, free] = [await page("region", "Reach"), await page("world", "W"), await page("gate", "G"), await page("gate", "Free")], ow = await put(w);
    await fact(gate, "gate", "Location", reach);
    await put(gate, { parentId: ow, at: [1, 0, 0] }); await put(free, { parentId: ow, at: [2, 0, 0] });
    expect(await linked(gate)).toEqual(["located in Reach", "located in W"]);
    expect(await linked(free)).toEqual(["located in W"]);
    const [own] = await t.db.select().from(links).where(and(eq(links.sourceId, free), isNull(links.deletedAt)));
    expect(own.origin).toBe("field");
  });
  it("leaves the page alone when its object is taken off, and brings it back as it was", async () => {
    const e = await page("world", "Kept"), o = await put(e, { at: [5, 5, 5], look: { color: "ember" } });
    await go({ op: "object.remove", ids: [o] });
    expect((await load()).objects.some((x) => x.id === o)).toBe(false); expect(await getEntry(t.db, e)).not.toBeNull();
    await go({ op: "object.restore", ids: [o] });
    expect((await load()).objects.find((x) => x.id === o)).toMatchObject({ at: [5, 5, 5], look: { color: "ember" } });
  });
  it("refuses pages that don't exist, broken numbers and unknown keys", async () => {
    await expect(put(uuid())).rejects.toThrow("doesn't exist");
    expect(change.safeParse({ op: "object.save", id: uuid(), patch: { at: [0, null, 0] } }).success).toBe(false);
    expect(change.safeParse({ op: "object.save", id: uuid(), patch: { universeId: uuid() } }).success).toBe(false);
    expect(change.safeParse({ op: "object.save", id: uuid(), patch: { look: { color: "url(x)" } } }).success).toBe(false);
  });
});

describe("paths and regions", () => {
  it("keeps a path's joins in step with the places it runs through, and keeps the owner's own", async () => {
    const [p, a, b, c, own] = [await page("path", "P"), await page("world", "PA"), await page("world", "PB"), await page("world", "PC"), await page("world", "Own")], [oa, ob, oc] = [await put(a), await put(b), await put(c)];
    await fact(p, "path", "joins", own);
    const pt = (on: string) => ({ id: uuid(), at: [0, 0, 0] as [number, number, number], on }), o = await put(p, { shape: "path", points: [pt(oa), { id: uuid(), at: [1, 1, 1] }, pt(ob)] });
    expect(await linked(p)).toEqual(["related to Own", "related to PA", "related to PB"]);
    await go({ op: "object.save", id: o, patch: { points: [pt(oa), pt(oc)] } });
    expect(await linked(p)).toEqual(["related to Own", "related to PA", "related to PC"]);
  });
  it("finds a region's members through what they're located in or orbit", async () => {
    const [r, s, w, m, off] = [await page("region", "R"), await page("system", "S"), await page("world", "RW"), await page("moon", "RM"), await page("world", "Unplaced")];
    await put(r, { shape: "region", region: { draw: "cloud", from: "members", reach: 4, blobs: [] } }); for (const x of [s, w, m]) await put(x);
    await fact(s, "system", "Region", r); await fact(w, "world", "Star system", s); await fact(m, "moon", "Orbits", w); await fact(off, "world", "Star system", s);
    expect((await load()).members[r].sort((a, b) => Number(b.direct) - Number(a.direct))).toEqual([{ id: s, direct: true }, { id: w, direct: false }, { id: m, direct: false }]);
    await go({ op: "member", regionId: r, entryId: w, on: true });
    expect(await linked(w)).toEqual(["located in R", "located in S"]); // The star system it's in stays
    await go({ op: "member", regionId: r, entryId: w, on: false });
    expect(await linked(w)).toEqual(["located in S"]);
  });
});

describe("when pages go", () => {
  it("hides the object with its page, and shows it again when the page is restored", async () => {
    const [w, moon] = [await page("world", "Going"), await page("moon", "Left behind")], ow = await put(w, { at: [10, 0, 0] }), om = await put(moon, { parentId: ow, orbit: { radius: 2, tilt: 0, speed: 1, phase: 0 } });
    await trashEntries(t.db, [w]);
    const m = await load();
    expect(m.objects.map((o) => o.id)).toContain(om); expect(m.objects.map((o) => o.id)).not.toContain(ow);
    expect(m.ghosts).toContainEqual({ id: ow, at: [10, 0, 0], parentId: null, orbit: null }); // So the moon keeps its place
    await restoreFromTrash(t.db, w);
    expect((await load()).objects.map((o) => o.id)).toContain(ow);
  });
  it("keeps whatever depended on a page deleted for good where it was", async () => {
    const [w, moon, gate, path] = [await page("world", "Gone"), await page("moon", "GM"), await page("gate", "GG"), await page("path", "GP")], ow = await put(w, { at: [10, 0, 0] });
    const om = await put(moon, { parentId: ow, orbit: { radius: 2, tilt: 0, speed: 1, phase: 0 } }), og = await put(gate, { parentId: ow, at: [1, 1, 0] }), op = await put(path, { shape: "path", points: [{ id: uuid(), at: [0, 0, 0], on: ow }, { id: uuid(), at: [3, 3, 3] }] });
    await trashEntries(t.db, [w]); await purge(t.db, { ids: [w] });
    const m = await load(), of = (id: string) => m.objects.find((o) => o.id === id)!;
    expect(of(om)).toMatchObject({ parentId: null, at: [10, 0, 0], orbit: { radius: 2 } });
    expect(of(og)).toMatchObject({ parentId: null, at: [11, 1, 0] });
    expect(of(op).points[0]).toEqual({ id: expect.any(String), at: [10, 0, 0] });
    expect(await t.db.select().from(mapObjects).where(eq(mapObjects.id, ow))).toHaveLength(0);
  });
  it("hands a merged page's place to the page it went into, unless that one has its own", async () => {
    const [old, into, other] = [await page("world", "Twice Named"), await page("world", "Once Named"), await page("world", "Placed Already")], spot = await put(old, { at: [3, 4, 5] }), own = await put(other);
    await mergeInto(t.db, old, into);
    expect((await load()).objects.find((o) => o.id === spot)).toMatchObject({ entryId: into, at: [3, 4, 5] });
    await mergeInto(t.db, into, other);
    expect((await load()).objects.filter((o) => o.entryId === other).map((o) => o.id)).toEqual([own]);
  });
  it("can give a place to another page", async () => {
    const [a, b] = [await page("world", "Old name"), await page("world", "New name")], o = await put(a, { at: [7, 7, 7] });
    await go({ op: "object.save", id: o, patch: { entryId: b } }); await trashEntries(t.db, [a]);
    expect((await load()).objects.find((x) => x.id === o)).toMatchObject({ entryId: b, at: [7, 7, 7] });
  });
});

describe("journeys, lines and ships", () => {
  it("reads who travels, where and when", async () => {
    const [j, ship, a, b] = [await page("journey", "J"), await page("ship", "Boat"), await page("world", "JA"), await page("world", "JB")], era = await page("era", "E"), [c1, c2] = [uuid(), uuid()];
    await fact(j, "journey", "who", ship);
    await go({ op: "call.put", id: c2, journeyId: j, placeId: b, arrives: { era, year: 9 }, leaves: null, note: "", position: 1 });
    await go({ op: "call.put", id: c1, journeyId: j, placeId: a, arrives: { era, year: 3 }, leaves: { era, year: 4 }, note: "Takes on sand", position: 0 });
    expect((await load()).journeys.find((x) => x.id === j)).toEqual({ id: j, who: [ship], calls: [{ id: c1, placeId: a, arrives: { era, year: 3 }, leaves: { era, year: 4 }, note: "Takes on sand" }, { id: c2, placeId: b, arrives: { era, year: 9 }, leaves: null, note: "" }] });
    expect(await linked(j)).toEqual(["calls at JA", "calls at JB", "undertaken by Boat"]);
    await go({ op: "call.remove", id: c1 }); expect((await load()).journeys.find((x) => x.id === j)!.calls.map((c) => c.id)).toEqual([c2]);
    await go({ op: "call.restore", id: c1 }); expect((await load()).journeys.find((x) => x.id === j)!.calls).toHaveLength(2);
  });
  it("reads a line's stops in order, its timetable and its ships", async () => {
    const [l, s, owner, a, b] = [await page("line", "L"), await page("ship", "Ferry"), await page("faction", "Owners"), await page("world", "LA"), await page("world", "LB")], f = (key: string, k: string) => type(key).fields.find((x) => x.key === k)!.id;
    await saveEntry(t.db, l, 1, { fields: { [f("line", "legs")]: "3 and 4 days", [f("line", "every")]: 7, [f("line", "route")]: "In a loop" } });
    await fact(l, "line", "stops", b, a); await fact(l, "line", "ships", s); await fact(s, "ship", "owner", owner);
    await saveEntry(t.db, s, (await getEntry(t.db, s))!.version, { fields: { [f("ship", "role")]: "Ferry" } });
    const m = await load();
    expect(m.lines.find((x) => x.id === l)).toEqual({ id: l, stops: [b, a], legs: [3, 4], every: 7, loop: true, ships: [{ id: s, starts: null, ends: null }] });
    expect(m.ships.find((x) => x.id === s)).toMatchObject({ role: "Ferry", ownerIds: [owner] }); expect(m.owners).toContainEqual({ id: owner, title: "Owners" });
  });
});

describe("styles, layers, views and settings", () => {
  it("adds, changes, removes and restores", async () => {
    const [style, layer, view] = [uuid(), uuid(), uuid()], look = { color: "#12ab9f", width: 0.1, dash: 1, gap: 1, glow: 1, flow: 0, marker: "none" as const };
    await go({ op: "style.put", id: style, name: "Mine", look }); await go({ op: "style.put", id: style, name: "Ours", look }); await go({ op: "layer.put", id: layer, name: "Layer" }); await go({ op: "view.put", id: view, name: "Chart", data: { ...openView, hidden: [style], labels: { [style]: "Alias" }, tint: "ember", ships: { show: "role", role: "Ferry" } } });
    let m = await load();
    expect(m.styles.at(-1)).toEqual({ id: style, name: "Ours", ...look }); expect(m.layers).toEqual([{ id: layer, name: "Layer" }]); expect(m.views[0]).toMatchObject({ name: "Chart", data: { tint: "ember", labels: { [style]: "Alias" } } });
    await go({ op: "style.remove", id: style }); m = await load(); expect(m.styles.some((s) => s.id === style)).toBe(false);
    await go({ op: "style.restore", id: style }); m = await load(); expect(m.styles.some((s) => s.id === style)).toBe(true);
  });
  it("saves guides and stops without touching each other", async () => {
    const guide = { id: uuid(), name: "Up", kind: "direction" as const, size: 50, at: [0, 0, 0] as [number, number, number], toward: [0, 1, 0] as [number, number, number], color: "pale" }, stop = { id: uuid(), at: 12, name: "The start", caption: "" };
    await go({ op: "settings", guides: [guide] }); await go({ op: "settings", stops: [stop] });
    expect((await load()).settings).toEqual({ guides: [guide], stops: [stop] });
  });
});

it("is in the export, and draws a small chart for a page", async () => {
  const [w, off] = [await page("world", "Charted"), await page("world", "Not placed")]; await put(w, { at: [100, 0, 100] });
  const names = (await exportFiles(t.db)).map((f) => f.name);
  for (const n of ["map_objects", "map_styles", "map_layers", "map_views"]) expect(names).toContain(`data/${n}.json`);
  expect((await miniMap(t.db, universeId, w))!.dots.find((d) => d.mine)).toMatchObject({ title: "Charted", at: [0, 0] });
  expect(await miniMap(t.db, universeId, off)).toBeNull();
});
