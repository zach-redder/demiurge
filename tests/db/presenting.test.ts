import { eq, getTableColumns, getTableName, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openView } from "@/lib/map";
import { whenRange } from "@/lib/release";
import type { Doc } from "@/lib/doc";
import * as schema from "@/server/db/schema";
import { presentingPool } from "@/server/db/presenting";
import { pageText } from "@/server/ai/world";
import { createEntry, getEntry, linksOf, purge, saveEntry, setLinkField, trashEntries } from "@/server/world/entries";
import { exportedTables } from "@/server/world/export";
import { addFlag } from "@/server/world/flags";
import { homeData } from "@/server/world/home";
import { loadMap } from "@/server/world/map";
import { addCommission } from "@/server/world/production";
import { listTags, searchEntries } from "@/server/world/search";
import { getTypes, getUniverse, relationByKey, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string, types: EntryType[], pool: Pool, seen: typeof t.db;
const { entries, links, typeFields, mapObjects, mapViews, assets, assetUses, editorNotes, entryReads, tasks, revisions } = schema;
const type = (k: string) => types.find((x) => x.key === k)!, field = (k: string, f: string) => type(k).fields.find((x) => x.key === f)!.id;
const make = async (k: string, title: string, more: Partial<Parameters<typeof createEntry>[1]> = {}) => (await createEntry(t.db, { universeId: u, typeId: type(k).id, title, useTemplate: false, ...more })).id;
const says = (...content: object[]) => ({ type: "doc", content: [{ type: "paragraph", content }] }) as unknown as Doc, words = (text: string, flag?: boolean) => ({ type: "text", text, ...(flag ? { marks: [{ type: "flag", attrs: { id: crypto.randomUUID(), kind: "question" } }] } : {}) }), names = (id: string, title: string) => ({ type: "mention", attrs: { id, title, label: null } });
/** Everything the presentation can read, from every table, as one text. */
const everything = async () => { let all = ""; for (const name of Object.values(exportedTables).map(getTableName)) all += JSON.stringify((await seen.execute(sql`select * from ${sql.identifier(name)}`)).rows); return all; };

let hero: string, villain: string, reveal: string, piece: string, chapter: string, scene: string;
beforeAll(async () => {
  t = await freshDatabase(); u = (await getUniverse(t.db)).id; types = await getTypes(t.db, u); pool = presentingPool(String(t.pool.options.connectionString)); seen = drizzle(pool, { schema, casing: "snake_case" }) as typeof t.db;
  const [secret] = await t.db.insert(typeFields).values({ typeId: type("character").id, label: "Truename", kind: "text", secret: true }).returning(), [kin] = await t.db.insert(typeFields).values({ typeId: type("character").id, label: "Hidden kin", kind: "links", secret: true, options: { relationTypeId: (await relationByKey(t.db, u, "related")).id } }).returning(); types = await getTypes(t.db, u);
  hero = await make("character", "Oru", { authorNotes: "NOTES-SECRET", fields: { [secret.id]: "FIELD-SECRET" } }); const cousin = await make("character", "Sela"); await setLinkField(t.db, hero, 1, kin.id, [cousin]);
  villain = await make("character", "VILLAIN-SECRET", { summary: "Nobody may know." }); reveal = await make("reveal", "REVEAL-SECRET"); await setLinkField(t.db, reveal, 1, field("reveal", "hides"), [villain]);
  piece = await make("piece", "The Long Night"); chapter = await make("chapter", "One"); scene = await make("scene", "Arrival", { body: says(words("Then "), names(villain, "VILLAIN-SECRET"), words(" and "), names(hero, "Oru"), words(" spoke.", true)) });
  const part = (await relationByKey(t.db, u, "part_of")).id, told = (await relationByKey(t.db, u, "revealed_in")).id;
  await t.db.insert(links).values([{ universeId: u, sourceId: chapter, targetId: piece, relationTypeId: part, origin: "part" }, { universeId: u, sourceId: scene, targetId: chapter, relationTypeId: part, origin: "part" }, { universeId: u, sourceId: reveal, targetId: scene, relationTypeId: told, origin: "beat", kind: "reveal" }]);
  const [quiet, open] = await t.db.insert(schema.tags).values([{ universeId: u, name: "TAG-SECRET" }, { universeId: u, name: "shared" }]).returning(); await t.db.insert(schema.entryTags).values([{ entryId: villain, tagId: quiet.id }, { entryId: villain, tagId: open.id }, { entryId: hero, tagId: open.id }]); await t.db.insert(schema.savedViews).values({ universeId: u, name: "VIEW-SECRET", filters: {} });
  await make("inbox", "INBOX-SECRET"); await addFlag(t.db, { entryId: hero, kind: "question", note: "FLAG-SECRET", place: "entry" }); await t.db.insert(tasks).values({ universeId: u, entryId: piece, title: "TASK-SECRET" }); await t.db.insert(editorNotes).values({ universeId: u, entryId: scene, kind: "cut", quote: "QUOTE-SECRET", message: "x" });
}, 30_000);
afterAll(async () => { await pool.end(); await t.pool.end(); });

describe("what a presentation can see", () => {
  it("holds no secret in any table", async () => { const all = await everything(); expect(all.match(/[A-Z]+-SECRET/g) ?? []).toEqual([]); expect(all).not.toContain("Truename"); expect(all).not.toContain("Nobody may know"); expect(all).toContain("Arrival"); expect(all).toContain("shared"); });
  it("keeps the rest of a text that names a hidden page, without the name or the flag", async () => {
    const body = JSON.stringify((await getEntry(seen, scene))!.body); expect(body).toContain("(hidden)"); expect(body).toContain("Then "); expect(body).toContain(hero); expect(body).not.toContain(villain); expect(body).not.toContain('"flag"');
  });
  it("can't find hidden pages by searching, or reach them by address", async () => { for (const q of ["VILLAIN-SECRET", "REVEAL-SECRET", "INBOX-SECRET", "NOTES-SECRET"]) expect((await searchEntries(seen, u, { q })).items.map((i) => i.title).filter((x) => x.includes("SECRET")), q).toEqual([]); expect(await getEntry(seen, villain)).toBeFalsy(); });
  it("leaves out links from secret facts, both ways", async () => { expect((await linksOf(seen, hero)).filter((l) => l.fieldId)).toEqual([]); const [sela] = await seen.select({ id: entries.id }).from(entries).where(eq(entries.title, "Sela")); expect(await linksOf(seen, sela.id)).toEqual([]); });
  it("hides a planet's moons with it, and pictures used only on hidden pages", async () => {
    const [sun] = await t.db.insert(mapObjects).values({ universeId: u, entryId: villain, shape: "body" }).returning(), [planet] = await t.db.insert(mapObjects).values({ universeId: u, entryId: hero, shape: "body", parentId: sun.id }).returning(), [free] = await t.db.insert(mapObjects).values({ universeId: u, entryId: piece, shape: "body" }).returning();
    await t.db.insert(mapObjects).values({ universeId: u, entryId: scene, shape: "body", parentId: planet.id }); expect((await seen.select({ id: mapObjects.id }).from(mapObjects)).map((o) => o.id)).toEqual([free.id]);
    const pictures = await Promise.all(["Portrait", "Shared"].map(async (n) => (await t.db.insert(assets).values({ entryId: await make("asset", n), kind: "image", path: "assets/x.png" }).returning())[0])); await t.db.insert(assetUses).values([{ assetId: pictures[0].id, entryId: villain, place: "image" }, { assetId: pictures[1].id, entryId: villain, place: "image" }, { assetId: pictures[1].id, entryId: hero, place: "image" }]);
    expect((await seen.select({ id: assets.id }).from(assets)).map((a) => a.id)).toEqual([pictures[1].id]);
  });
  it("hides pictures only a hidden page or a secret fact uses, however they're used", async () => {
    const picture = async (name: string) => { const id = await make("asset", name); return { id, asset: (await t.db.insert(assets).values({ entryId: id, kind: "image", path: "assets/x.png" }).returning())[0].id }; };
    const [gallery, shared, fact, plain, free] = [await picture("Gallery"), await picture("Both galleries"), await picture("Secret fact"), await picture("Plain fact"), await picture("Not used")], related = (await relationByKey(t.db, u, "related")).id;
    const pick = (sourceId: string, targetId: string) => ({ universeId: u, sourceId, targetId, relationTypeId: related, origin: "pick" as const, slot: "gallery" as const }); await t.db.insert(links).values([pick(villain, gallery.id), pick(villain, shared.id), pick(hero, shared.id)]);
    const [face, badge] = await t.db.insert(typeFields).values([{ typeId: type("character").id, label: "True face", kind: "image", secret: true }, { typeId: type("character").id, label: "Badge", kind: "image" }]).returning(); await t.db.update(entries).set({ fields: sql`${entries.fields} || ${JSON.stringify({ [face.id]: fact.asset, [badge.id]: plain.asset })}::jsonb` }).where(eq(entries.id, hero));
    const ids = (await seen.select({ id: assets.id }).from(assets)).map((a) => a.id); expect([gallery, shared, fact, plain, free].map((x) => ids.includes(x.asset))).toEqual([false, true, false, true, true]);
  });
  it("doesn't bring a hidden picture back for a credit or a page in the trash", async () => {
    const picture = async (name: string, on: string[]) => { const id = await make("asset", name), [a] = await t.db.insert(assets).values({ entryId: id, kind: "image", path: "assets/x.png" }).returning(); if (on.length) await t.db.insert(assetUses).values(on.map((entryId) => ({ assetId: a.id, entryId, place: "image" }))); return { id, asset: a.id }; };
    const artist = await make("creator", "Ibb"), binned = await make("character", "Binned"), [credited, trashed, showing, both] = [await picture("Credited", [villain]), await picture("Trashed", [villain, binned]), await picture("Showing", []), await picture("Showing and placed", [hero])], [linked, binnedFact] = [await picture("Linked from hidden", []), await picture("In a binned secret", [])];
    const link = (sourceId: string, targetId: string, relationTypeId: string) => ({ universeId: u, sourceId, targetId, relationTypeId, origin: "manual" as const }), worked = (await relationByKey(t.db, u, "worked_on")).id, related = (await relationByKey(t.db, u, "related")).id;
    await t.db.insert(links).values([link(artist, credited.id, worked), link(hero, credited.id, related), link(showing.id, villain, related), link(both.id, villain, related), link(villain, linked.id, related)]); const [mask] = await t.db.insert(typeFields).values({ typeId: type("character").id, label: "Mask", kind: "image", secret: true }).returning(); await t.db.update(entries).set({ fields: { [mask.id]: binnedFact.asset } }).where(eq(entries.id, binned)); await trashEntries(t.db, [binned]);
    const ids = (await seen.select({ id: assets.id }).from(assets)).map((a) => a.id); expect([credited, trashed, showing, both, linked, binnedFact].map((x) => ids.includes(x.asset))).toEqual([false, false, false, true, false, false]);
  });
  it("keeps what someone was hired for off their credit", async () => { const creator = await make("creator", "Wren"); await addCommission(t.db, u, piece, { ask: "ASK-SECRET", creatorId: creator, amount: 100, currency: "USD", status: "Briefed", dueOn: null, note: "" }); const seenLinks = await linksOf(seen, creator); expect(seenLinks).toHaveLength(1); expect(JSON.stringify(seenLinks)).not.toContain("ASK-SECRET"); });
  it("drops a hidden object's label from the map's saved views", async () => {
    const objects = await t.db.select().from(mapObjects), [gone, there] = [objects.find((o) => o.entryId === villain)!, objects.find((o) => o.entryId === piece)!]; await t.db.insert(mapViews).values({ universeId: u, name: "Mine", data: { ...openView, tint: "canon", labels: { [gone.id]: "LABEL-SECRET", [there.id]: "Kept" }, hidden: [gone.id, there.id] } });
    const [view] = await seen.select().from(mapViews); expect(view.data).toEqual({ ...openView, tint: "canon", labels: { [there.id]: "Kept" }, hidden: [there.id] });
  });
  it("still holds no secret in any table", async () => { expect((await everything()).match(/[A-Z]+-SECRET/g) ?? []).toEqual([]); });
  it("shows a reveal and what it hid once the piece's release has fully passed", async () => {
    const out = async (release: string) => { const now = (await getEntry(t.db, piece))!; await saveEntry(t.db, piece, now.version, { fields: { ...now.fields, [field("piece", "release")]: release } }); return Boolean(await getEntry(seen, villain)); };
    expect(await out("2999")).toBe(false); expect(await out("not a date")).toBe(false); expect(await out("2020-S2")).toBe(true); expect(JSON.stringify((await getEntry(seen, scene))!.body)).toContain("VILLAIN-SECRET"); expect(await out("2999")).toBe(false);
  });
});

it("keeps a board's notes hidden after it became another kind of page", async () => {
  const note = { cards: [{ id: "1", t: "note" as const, at: [0, 0] as [number, number], w: 200, text: "TURNED-SECRET", accent: null }], lines: [] }, turned = await make("term", "TURNED-SECRET", { board: note }), emptied = await make("term", "Once a board", { board: { cards: [], lines: [] } });
  expect(await getEntry(seen, turned)).toBeFalsy(); expect((await everything()).match(/TURNED-SECRET/g) ?? []).toEqual([]); expect(await getEntry(seen, emptied)).toMatchObject({ title: "Once a board" });
});
it("shows covers, but no idea board and not where the writing stopped", async () => {
  const pages = await Promise.all(["Seen cover", "Hidden cover"].map(async (n) => { const id = await make("asset", n); return (await t.db.insert(assets).values({ entryId: id, kind: "image", path: "assets/x.png" }).returning())[0]; })), cover = (i: number) => ({ id: pages[i].id, y: 50, tint: "#d0a070" });
  const [open, other] = [await make("world", "Ossa"), await make("world", "Vail")]; await saveEntry(t.db, open, 1, { cover: cover(0), body: says(words("Sand.")) }); await saveEntry(t.db, other, 1, { cover: cover(1) }); await setLinkField(t.db, reveal, (await getEntry(t.db, reveal))!.version, field("reveal", "hides"), [villain, pages[1].entryId]);
  const board = await make("board", "BOARD-SECRET", { board: { cards: [{ id: "1", t: "note", at: [0, 0], w: 200, text: "GUESS-SECRET", accent: null }, { id: "2", t: "page", at: [0, 0], w: 200, entryId: open }], lines: [] } });
  expect((await getEntry(t.db, open))!.writtenAt).toBeInstanceOf(Date); expect(await getEntry(seen, open)).toMatchObject({ cover: cover(0), writtenAt: null, stoppedAt: null }); expect((await getEntry(seen, other))!.cover).toBeNull();
  expect(await getEntry(seen, board)).toBeFalsy(); expect(await linksOf(seen, open)).toEqual([]); expect((await everything()).match(/[A-Z]+-SECRET/g) ?? []).toEqual([]);
});

it("the screens everyone meets read well through the views", async () => { expect((await listTags(seen, u)).map((x) => x.name)).toEqual(["shared"]); expect((await homeData(seen, u)).inbox).toBe(0); expect((await loadMap(seen, u)).entries.map((e) => e.title)).not.toContain("VILLAIN-SECRET"); });

describe("what a presentation can't do", () => {
  it("write anything", async () => { for (const go of [() => seen.update(entries).set({ title: "x" }), () => seen.insert(schema.tags).values({ universeId: u, name: "x" }), () => seen.execute(sql`update public.entries set title = 'x'`)]) await expect(Promise.resolve().then(go)).rejects.toThrow(); });
  it("give a page a version that a save would take", async () => { const page = (await getEntry(seen, hero))!; expect(page.version).toBeLessThan(0); expect((await saveEntry(t.db, hero, page.version, { body: page.body }))).not.toHaveProperty("version", page.version + 1); expect((await getEntry(t.db, hero))!.authorNotes).toBe("NOTES-SECRET"); });
  it("start on a connection that sees everything", async () => { const { Pool } = await import("pg"), good = presentingPool(String(t.pool.options.connectionString)), bad = new Pool({ ...(good as unknown as { options: object }).options, options: "" }); await expect(bad.query("select 1")).rejects.toThrow("isn’t set up right"); await bad.end(); await good.end(); });
});

it("every view has the columns of its table, in the same types", async () => {
  const { rows } = await t.pool.query<{ table_schema: string; table_name: string; column_name: string; data_type: string }>("select table_schema, table_name, column_name, data_type from information_schema.columns where table_schema in ('public', 'presenting') order by column_name"), of = (s: string, n: string) => rows.filter((r) => r.table_schema === s && r.table_name === n).map((r) => `${r.column_name} ${r.data_type}`);
  const views = [...new Set(rows.filter((r) => r.table_schema === "presenting" && r.table_name !== "hidden").map((r) => r.table_name))]; expect(views.length).toBeGreaterThan(12); for (const v of views) expect(of("presenting", v), v).toEqual(of("public", v)); expect(Object.keys(getTableColumns(entries)).length).toBe(of("presenting", "entries").length);
});
it("reads rough dates the way the site does", async () => {
  for (const w of ["2031", "2031-S1", "2031-S2", "2031-S3", "2031-S4", "2031-01", "2031-12", "2031-06-14", "2032-02-29", "2031-12-31"]) expect(new Date((await t.pool.query<{ at: string }>("select presenting.passed_at($1) as at", [w])).rows[0].at).getTime(), w).toBe(whenRange(w)[1]);
  for (const w of ["", "2031-02-31", "soon", "2031-13", null]) expect((await t.pool.query<{ at: string | null }>("select presenting.passed_at($1) as at", [w])).rows[0].at, String(w)).toBeNull();
});
it("a page's secret links are marked as the author's own", async () => { const w = { db: t.db, universeId: u }, [sela] = await t.db.select({ id: entries.id }).from(entries).where(eq(entries.title, "Sela")); expect((await pageText(w, sela.id))!.split("<author_only>")[0]).not.toContain("Oru"); expect(await pageText(w, sela.id)).toContain("Oru"); expect(await pageText(w, sela.id, 1500, true)).not.toContain("Oru"); });
it("deleting a page for good takes its notes and memories along", async () => {
  const id = await make("scene", "Doomed"); await t.db.insert(editorNotes).values({ universeId: u, entryId: id, kind: "cut", quote: "gone", message: "x" }); await t.db.insert(entryReads).values({ universeId: u, entryId: id, memoryOf: "x" });
  await trashEntries(t.db, [id]); await purge(t.db, { ids: [id] }); for (const table of [editorNotes, entryReads, revisions]) expect(await t.db.select().from(table).where(eq(table.entryId, id))).toEqual([]);
});
