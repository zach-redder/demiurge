import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { filesOn, type Board } from "@/lib/board";
import { docOf, paragraph } from "@/lib/doc";
import * as schema from "@/server/db/schema";
import { boardOf } from "@/server/world/board";
import { addLink, createEntry, describeLink, removeLink, restoreLink, getEntry, linksOf, listRevisions, mergeInto, purge, restoreRevision, saveEntry, trashEntries } from "@/server/world/entries";
import { exportFiles } from "@/server/world/export";
import { homeData } from "@/server/world/home";
import { patch as patchSchema } from "@/server/world/schemas";
import { searchEntries } from "@/server/world/search";
import { getTypes, getUniverse, relationByKey, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

const { entries, assets, assetUses, links } = schema;
let t: Awaited<ReturnType<typeof freshDatabase>>, u: string, types: EntryType[];
beforeAll(async () => { t = await freshDatabase(); u = (await getUniverse(t.db)).id; types = await getTypes(t.db, u); });
afterAll(() => t.pool.end());
const make = (key: string, title: string, more = {}) => createEntry(t.db, { universeId: u, typeId: types.find((x) => x.key === key)!.id, title, useTemplate: false, ...more });
const save = async (id: string, patch: Parameters<typeof saveEntry>[3], reason?: Parameters<typeof saveEntry>[4]) => saveEntry(t.db, id, (await getEntry(t.db, id))!.version, patch, reason);
const picture = async (title: string) => { const page = await make("asset", title), [a] = await t.db.insert(assets).values({ entryId: page.id, kind: "image", path: `assets/${title}.png`, filename: `${title}.png` }).returning(); return { page: page.id, id: a.id }; };
const uses = async (entryId: string) => (await t.db.select({ asset: assetUses.assetId, place: assetUses.place }).from(assetUses).where(eq(assetUses.entryId, entryId))).map((x) => `${x.place} ${x.asset}`).sort();

describe("a cover", () => {
  it("is kept with the page and counted as a use of the picture", async () => {
    const [a, b, page] = [await picture("dunes"), await picture("ice"), await make("world", "Ossa")];
    await save(page.id, { cover: { id: a.id, y: 40, tint: "#d0a070" }, imageId: b.id }); expect((await getEntry(t.db, page.id))!.cover).toEqual({ id: a.id, y: 40, tint: "#d0a070" }); expect(await uses(page.id)).toEqual([`cover ${a.id}`, `image ${b.id}`]);
    await save(page.id, { cover: { id: b.id, y: 0, tint: "#a0c0f0" } }); expect(await uses(page.id)).toEqual([`cover ${b.id}`, `image ${b.id}`]); await save(page.id, { cover: null }); expect(await uses(page.id)).toEqual([`image ${b.id}`]);
  });
  it("goes when its picture is deleted for good", async () => { const a = await picture("gone"), page = await make("world", "Vail"); await save(page.id, { cover: { id: a.id, y: 50, tint: "#d0a070" }, imageId: a.id }); await trashEntries(t.db, [a.page]); await purge(t.db, { ids: [a.page] }); expect(await getEntry(t.db, page.id)).toMatchObject({ cover: null, imageId: null }); });
  it("only takes a real color", () => { const id = crypto.randomUUID(); expect(patchSchema.safeParse({ cover: { id, y: 50, tint: "#d0a070" } }).success).toBe(true); for (const tint of ["red", "url(x)", "#fff", "#d0a070;x"]) expect(patchSchema.safeParse({ cover: { id, y: 50, tint } }).success, tint).toBe(false); });
});

describe("where the writing stopped", () => {
  it("moves with the owner's own writing, and with nothing else", async () => {
    const page = await make("scene", "Arrival", { body: docOf(paragraph("Then the gate opened.")) }); expect(page).toMatchObject({ writtenAt: null, stoppedAt: null });
    await save(page.id, { summary: "x" }); expect((await getEntry(t.db, page.id))!.writtenAt).toBeNull();
    await save(page.id, { body: docOf(paragraph("Then the gate opened. Nobody spoke."), paragraph("Morning.")) }); await save(page.id, { body: docOf(paragraph("Then the gate opened. Nobody at all spoke."), paragraph("Morning.")) });
    const now = (await getEntry(t.db, page.id))!; expect(now.writtenAt).toBeInstanceOf(Date); expect(now.bodyText.slice(0, now.stoppedAt!)).toBe("Then the gate opened. Nobody at all ");
    await save(page.id, { body: now.body }); expect((await getEntry(t.db, page.id))!.writtenAt).toEqual(now.writtenAt); await save(page.id, { body: docOf(paragraph("Merged.")) }, "merge"); expect((await getEntry(t.db, page.id))!.writtenAt).toEqual(now.writtenAt);
    await restoreRevision(t.db, (await listRevisions(t.db, page.id)).at(-1)!.id); expect((await getEntry(t.db, page.id))!).toMatchObject({ stoppedAt: null, bodyText: "Then the gate opened." });
  });
});

describe("an idea board", () => {
  const note = (id: string, text: string, x = 0) => ({ id, t: "note" as const, at: [x, 0] as [number, number], w: 200, text, accent: null }), page = (id: string, entryId: string, x = 0) => ({ id, t: "page" as const, at: [x, 0] as [number, number], w: 256, entryId });
  const pins = async (id: string) => (await t.db.select().from(links).where(and(eq(links.sourceId, id), eq(links.origin, "pin"), isNull(links.deletedAt)))).map((l) => l.targetId).sort();
  it("records what's on it, but a drawn line is no connection", async () => {
    const [a, b, art, board] = [await make("character", "Oru"), await make("character", "Sela"), await picture("sketch"), await make("board", "Act two")];
    const drawn: Board = { cards: [page("1", a.id), page("2", b.id, 400), note("3", "What if the comet is a door?"), { id: "4", t: "picture", at: [0, 500], w: 300, h: 200, file: art.id }], lines: [{ id: "l", from: "1", to: "2", label: "secretly siblings" }] };
    await save(board.id, { board: drawn }); expect(await pins(board.id)).toEqual([a.id, b.id].sort()); expect(await uses(board.id)).toEqual([`drawing ${art.id}`]);
    expect((await linksOf(t.db, a.id)).map((l) => l.entry.id)).toEqual([board.id]); expect((await searchEntries(t.db, u, { q: "comet" })).items.map((e) => e.id)).toContain(board.id); expect((await getEntry(t.db, board.id))!.words).toBe(0);
    await save(board.id, { board: { cards: [drawn.cards[0]], lines: [] } }); expect(await pins(board.id)).toEqual([a.id]); expect(await uses(board.id)).toEqual([]);
    const full = (await listRevisions(t.db, board.id))[1]; await restoreRevision(t.db, full.id); const back = (await getEntry(t.db, board.id))!; expect(back.board).toEqual(drawn); expect([...filesOn(back.board)]).toEqual([art.id]); expect(await pins(board.id)).toHaveLength(2); expect(back.bodyText).toContain("comet");
  });
  it("keeps its notes searchable when only the text beside it changes, and leaves pages it names out when they don't exist", async () => { const board = await make("board", "B", { board: { cards: [note("1", "Lanterns"), page("2", crypto.randomUUID())], lines: [] } }); expect(await pins(board.id)).toEqual([]); await save(board.id, { body: docOf(paragraph("About this")) }); expect((await getEntry(t.db, board.id))!.bodyText).toBe("About this\nLanterns"); });
  it("makes a line true: a real link both pages show, given back so it can be undone", async () => { const [a, b] = [await make("character", "Ama"), await make("character", "Bo")], rel = await relationByKey(t.db, u, "related"); const { id: id } = await addLink(t.db, { universeId: u, sourceId: a.id, targetId: b.id, relationTypeId: rel.id }); expect((await linksOf(t.db, b.id))[0]).toMatchObject({ id, outgoing: false, origin: "manual" }); expect(await addLink(t.db, { universeId: u, sourceId: a.id, targetId: b.id, relationTypeId: rel.id })).toEqual({ id, made: false }); });
  it("sits beside the other when two boards are merged", async () => { const [x, y] = [await make("board", "X", { board: { cards: [note("1", "one")], lines: [] } }), await make("board", "Y", { board: { cards: [note("2", "two"), note("3", "three", 300)], lines: [{ id: "l", from: "2", to: "3", label: "" }] } })]; await mergeInto(t.db, y.id, x.id); const { board } = (await getEntry(t.db, x.id))!; expect(board!.cards.map((c) => c.at[0])).toEqual([0, 296, 596]); expect(board!.lines).toHaveLength(1); });
  it("comes out readable in the export, with covers", async () => {
    const files = await exportFiles(t.db), text = (end: string) => { const f = files.find((x) => x.name.endsWith(end)); return f && "text" in f ? f.text : ""; }; const act = text("/Act two.md"); expect(act).toContain("- [[Oru]]"); expect(act).toContain("- [[Oru]] — secretly siblings — [[Sela]]"); expect(act).toContain("What if the comet is a door?");
    const [entry] = await t.db.select().from(entries).where(eq(entries.title, "Act two")); expect(JSON.parse(text("data/entries.json")).find((e: { id: string }) => e.id === entry.id).board).toEqual(entry.board);
  });
  it("refuses anything that isn't a board", () => { for (const board of [{ cards: [{ id: "1", t: "page", at: [0, 0], w: 200, entryId: "x" }], lines: [] }, { cards: [note("1", "x".repeat(10_001))], lines: [] }, { cards: [], lines: [], more: 1 }]) expect(patchSchema.safeParse({ board }).success).toBe(false); });
});

describe("Home's way back into the story", () => {
  const link = async (sourceId: string, targetId: string) => t.db.insert(links).values({ universeId: u, sourceId, targetId, relationTypeId: (await relationByKey(t.db, u, "part_of")).id, origin: "part" });
  it("goes to the scene written in last, inside its piece, and never to a note, a board or anything only renamed", async () => {
    const [piece, chapter, scene] = [await make("piece", "The Long Night"), await make("chapter", "One"), await make("scene", "Low water")]; await link(chapter.id, piece.id); await link(scene.id, chapter.id);
    await save(scene.id, { body: docOf(paragraph("The tide went out."), { type: "paragraph" }, paragraph("It did not come back.")) });
    const other = await make("character", "Ilse", { body: docOf(paragraph("A potter.")) }); await save(other.id, { summary: "Newer, but not written in" }); const inbox = await make("inbox", "Idea"); await save(inbox.id, { body: docOf(paragraph("An idea.")) });
    const { resume } = await homeData(t.db, u); expect(resume).toMatchObject({ title: "Low water", root: "The Long Night", before: "The tide went out.\nIt did not come back.", after: "", href: `/e/${piece.id}/work?part=${scene.id}#at-${scene.id}-39` });
    await save(piece.id, { cover: { id: (await picture("tide")).id, y: 50, tint: "#80a0c0" } }); expect((await homeData(t.db, u)).resume?.cover?.tint).toBe("#80a0c0");
    await trashEntries(t.db, [piece.id]); expect((await homeData(t.db, u)).resume?.title).not.toBe("Low water"); expect((await homeData(t.db, u, false)).resume).toBeNull();
  });
});

describe("what a board says is already true", () => {
  it("shows connections between its pages, and leaves out mentions and pages that aren't on it", async () => {
    const [a, b, c] = [await make("character", "Osk"), await make("character", "Berrin"), await make("character", "Tamsin")], rel = (await relationByKey(t.db, u, "related")) ?? (await t.db.select().from(schema.relationTypes))[0], other = { note: "", universeId: u, relationTypeId: rel.id };
    const { id: linkId } = await addLink(t.db, { ...other, sourceId: a.id, targetId: b.id }); await addLink(t.db, { ...other, sourceId: a.id, targetId: c.id });
    await save(b.id, { body: docOf({ type: "paragraph", content: [{ type: "mention", attrs: { id: a.id, title: "Osk" } }] }) });
    const board = await make("board", "Threads"), card = (entryId: string) => ({ id: crypto.randomUUID(), t: "page" as const, at: [0, 0] as [number, number], w: 256, entryId });
    await save(board.id, { board: { cards: [card(a.id), card(b.id)], lines: [] } });
    const found = await boardOf(t.db, board.id); expect(found.pages.map((p) => p.title).sort()).toEqual(["Berrin", "Osk"]); expect(found.real).toEqual([{ id: linkId, from: a.id, to: b.id, relationId: rel.id, name: rel.name, manual: true }]);
    await trashEntries(t.db, [b.id]); expect(await boardOf(t.db, board.id)).toMatchObject({ pages: [{ id: a.id }], real: [] });
  });
});

describe("a connection made or removed from a board", () => {
  it("never costs an older connection its note or dates", async () => {
    const [a, b] = [await make("character", "Hest"), await make("character", "Ivo")], rel = (await t.db.select().from(schema.relationTypes))[0], pair = { universeId: u, relationTypeId: rel.id, sourceId: a.id, targetId: b.id }, row = async (id: string) => (await t.db.select().from(links).where(eq(links.id, id)))[0];
    const first = await addLink(t.db, { ...pair, note: "Since the flood" }); expect(first.made).toBe(true); await describeLink(t.db, first.id, { note: "Since the flood", starts: { era: "", year: 12 }, ends: null });
    expect(await addLink(t.db, { ...pair, note: "" })).toEqual({ id: first.id, made: false }); expect(await row(first.id)).toMatchObject({ note: "Since the flood", starts: { era: "", year: 12 } });
    await removeLink(t.db, first.id); expect((await row(first.id)).deletedAt).not.toBeNull(); expect(await restoreLink(t.db, first.id)).toBe(first.id); expect(await row(first.id)).toMatchObject({ note: "Since the flood", starts: { era: "", year: 12 }, deletedAt: null });
    // Made again by hand in between: that one stays, and there is still only one.
    await removeLink(t.db, first.id); const second = await addLink(t.db, pair); expect(second.made).toBe(true); expect(await restoreLink(t.db, first.id)).toBe(second.id);
    expect(await t.db.select({ id: links.id }).from(links).where(and(eq(links.sourceId, a.id), eq(links.targetId, b.id), isNull(links.deletedAt)))).toEqual([{ id: second.id }]);
  });
});
