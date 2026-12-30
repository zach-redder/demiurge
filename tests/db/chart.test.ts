import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addItems, newDrawing, removeItems, type Drawing, type Item } from "@/lib/chart";
import { assets, assetUses, entries, entryTypes, links } from "@/server/db/schema";
import { createEntry, getEntry, linksOf, listRevisions, mergeInto, purge, restoreRevision, saveEntry, trashEntries } from "@/server/world/entries";
import { exportFiles } from "@/server/world/export";
import { drawing as shape } from "@/server/world/schemas";
import { getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string, chart: string, world: string, picture: string;
beforeAll(async () => {
  t = await freshDatabase(); u = (await getUniverse(t.db)).id;
  const type = async (key: string) => (await t.db.select({ id: entryTypes.id }).from(entryTypes).where(eq(entryTypes.key, key)))[0].id;
  chart = await type("chart"); world = await type("world"); const file = await createEntry(t.db, { universeId: u, typeId: await type("asset"), title: "Parchment" });
  [{ id: picture }] = await t.db.insert(assets).values({ entryId: file.id, kind: "image", filename: "a.png", mime: "image/png", size: 1, path: "a.png" }).returning({ id: assets.id });
});
afterAll(() => t.pool.end());
const place = async (title: string) => (await createEntry(t.db, { universeId: u, typeId: world, title })).id;
const page = (title: string) => createEntry(t.db, { universeId: u, typeId: chart, title });
const pin = (entryId: string, id = `p-${entryId}`): Item => ({ id, t: "pin", at: [10, 10], entryId, named: true, size: 40 });
const withPins = (...ids: string[]): Drawing => { const d = newDrawing("world"); return addItems(d, d.layers[0].id, ids.map((i) => pin(i))); };
const pinned = async (id: string) => (await t.db.select({ to: links.targetId }).from(links).where(and(eq(links.sourceId, id), eq(links.origin, "pin"), isNull(links.deletedAt)))).map((l) => l.to).sort();
const save = async (id: string, drawing: Drawing) => saveEntry(t.db, id, (await getEntry(t.db, id))!.version, { drawing });

describe("drawings", () => {
  it("turns pins into links both pages can see, and drops them when the pin goes", async () => {
    const [m, a, b] = [(await page("Coast")).id, await place("Aldermere"), await place("Bray")], d = withPins(a, b); await save(m, d);
    expect(await pinned(m)).toEqual([a, b].sort()); expect((await linksOf(t.db, a)).some((l) => !l.outgoing && l.origin === "pin" && l.entry.id === m)).toBe(true);
    await save(m, removeItems(d, new Set([`p-${a}`]))); expect(await pinned(m)).toEqual([b]);
  });
  it("makes one link for several pins to the same page, and none for a page that doesn't exist or for itself", async () => {
    const m = (await page("Doubles")).id, a = await place("Carrow"), d = newDrawing("city"), drawn = addItems(d, d.layers[0].id, [pin(a, "1"), pin(a, "2"), pin(crypto.randomUUID(), "3"), pin(m, "4")]);
    await save(m, drawn); expect(await pinned(m)).toEqual([a]);
  });
  it("leaves the pins alone when something else on the page changes", async () => { const m = (await page("Still")).id, a = await place("Dunmoor"); await save(m, withPins(a)); await saveEntry(t.db, m, (await getEntry(t.db, m))!.version, { summary: "New words" }); expect(await pinned(m)).toEqual([a]); expect((await getEntry(t.db, m))!.drawing?.layers[0].items).toHaveLength(1); });
  it("brings back an old drawing with its pins, and an empty one too", async () => {
    const m = (await page("Old")).id, a = await place("Eastlight"), b = await place("Fenwatch"); await save(m, withPins(a)); const then = (await getEntry(t.db, m))!.version; await save(m, withPins(b));
    const all = await listRevisions(t.db, m); await restoreRevision(t.db, all.find((r) => r.version === then)!.id); expect(await pinned(m)).toEqual([a]);
    await restoreRevision(t.db, all.at(-1)!.id); expect((await getEntry(t.db, m))!.drawing).toBeNull(); expect(await pinned(m)).toEqual([]);
  });
  it("keeps both drawings when one map is merged into another", async () => { const [m, n] = [(await page("North half")).id, (await page("South half")).id], a = await place("Gale"), b = await place("Hythe"); await save(m, withPins(a)); await save(n, withPins(b)); await mergeInto(t.db, m, n); expect(await pinned(n)).toEqual([a, b].sort()); });
  it("knows which pictures a drawing uses", async () => {
    const m = (await page("Pictured")).id, d = { ...newDrawing("deck"), ground: { ink: "sea", texture: "none" as const, file: picture } }, uses = () => t.db.select().from(assetUses).where(eq(assetUses.entryId, m));
    await save(m, d); expect((await uses()).map((x) => [x.assetId, x.place])).toEqual([[picture, "drawing"]]); await save(m, newDrawing("deck")); expect(await uses()).toHaveLength(0);
  });
  it("leaves no pins behind when a map or a pinned page is deleted for good", async () => { const m = (await page("Brief")).id, a = await place("Ilk"); await save(m, withPins(a)); await trashEntries(t.db, [a]); await purge(t.db, { ids: [a] }); expect(await pinned(m)).toEqual([]); expect((await save(m, (await getEntry(t.db, m))!.drawing!)).ok).toBe(true); });
  it("is part of the full export", async () => { const file = (await exportFiles(t.db)).find((f) => f.name === "data/entries.json"), rows = JSON.parse((file as { text: string }).text) as { title: string; drawing: Drawing | null }[]; expect(rows.find((r) => r.title === "Coast")?.drawing?.layers.length).toBeGreaterThan(0); });
  it("accepts what the editor makes, and nothing that could break a page", () => {
    const d = newDrawing("world"); expect(shape.safeParse(d).success).toBe(true);
    for (const bad of [{ ...d, size: [2000, 1e9] }, { ...d, ground: { ...d.ground, ink: "url(https://x.test)" } }, { ...d, layers: [{ ...d.layers[0], items: [{ ...pin(crypto.randomUUID()), at: [NaN, 0] }] }] }, { ...d, extra: 1 }]) expect(shape.safeParse(bad).success).toBe(false);
  });
  it("gives the world new types and relations when it was made before this milestone", async () => { const keys = (await t.db.select({ key: entryTypes.key }).from(entryTypes)).map((x) => x.key); for (const k of ["chart", "word", "phrase"]) expect(keys).toContain(k); expect((await t.db.select({ d: entries.drawing }).from(entries).limit(1))).toHaveLength(1); });
});
