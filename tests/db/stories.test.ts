import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { docOf } from "@/lib/doc";
import { totals } from "@/lib/money";
import { assets, commissions, entries, entryTypes, links, tasks, typeFields, universes } from "@/server/db/schema";
import { createEntry, getEntry, linksOf, listRevisions, purge, restoreRevision, saveEntry, setLinkField, trashEntries } from "@/server/world/entries";
import { addCommission, addTask, deliver, productionOf, saveCommission, saveTask } from "@/server/world/production";
import { removeField, saveField } from "@/server/world/settings";
import { addBeat, chronology, removeBeat, saveBeat, storyData } from "@/server/world/stories";
import { getCalendar, getTypes, getUniverse, relationByKey, saveCalendar, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, universeId: string, types: EntryType[];
beforeAll(async () => { t = await freshDatabase(); universeId = (await getUniverse(t.db)).id; types = await getTypes(t.db, universeId); });
afterAll(() => t.pool.end());

const type = (key: string) => types.find((x) => x.key === key)!, field = (key: string, f: string) => type(key).fields.find((x) => x.key === f || x.label === f)!;
const make = (key: string, title: string) => createEntry(t.db, { universeId, typeId: type(key).id, title });
const version = async (id: string) => (await getEntry(t.db, id))!.version;
const facts = async (id: string, key: string, values: Record<string, unknown>) => saveEntry(t.db, id, await version(id), { fields: Object.fromEntries(Object.entries(values).map(([k, v]) => [field(key, k).id, v])) });
const join = async (id: string, key: string, f: string, ...to: string[]) => setLinkField(t.db, id, await version(id), field(key, f).id, to);

describe("a universe made before stories existed", () => {
  it("is offered the new types and facts once, and keeps the owner's changes", async () => {
    const old = await freshDatabase("old");
    try {
      const u = await getUniverse(old.db), before = await getTypes(old.db, u.id), piece = before.find((x) => x.key === "piece")!, medium = piece.fields.find((f) => f.key === "medium")!, logline = piece.fields.find((f) => f.key === "logline")!;
      // Back to how Milestone 1 left it, with one fact renamed and one type removed by the owner
      for (const f of before.flatMap((x) => x.fields)) if (["status", "release", "phase", "pitch", "headliner", "title_style", "research", "opens", "closes", "pieces"].includes(f.key ?? "")) await old.db.delete(typeFields).where(eq(typeFields.id, f.id));
      await old.db.update(typeFields).set({ key: null });
      await old.db.update(typeFields).set({ label: "Hook" }).where(eq(typeFields.id, logline.id));
      await old.db.delete(entryTypes).where(eq(entryTypes.key, "convergence"));
      await old.db.update(entryTypes).set({ deletedAt: new Date() }).where(eq(entryTypes.key, "ship"));
      await old.db.update(universes).set({ starterVersion: 1 });

      await Promise.all([getUniverse(old.db), getUniverse(old.db)]);
      const after = await getTypes(old.db, u.id), now = after.find((x) => x.key === "piece")!;
      expect(now.fields.find((f) => f.id === medium.id)?.key).toBe("medium");
      expect(now.fields.filter((f) => f.label === "Medium")).toHaveLength(1);
      expect(now.fields.find((f) => f.id === logline.id)).toMatchObject({ label: "Hook", key: null });
      for (const key of ["status", "release", "phase", "headliner"]) expect(now.fields.filter((f) => f.key === key), key).toHaveLength(1);
      expect(now.fields.find((f) => f.key === "phase")!.options.typeIds).toEqual([after.find((x) => x.key === "phase")!.id]);
      expect(after.filter((x) => x.key === "convergence")).toHaveLength(1);
      expect(after.some((x) => x.key === "ship")).toBe(false);
    } finally { await old.pool.end(); }
  });
});

describe("dates inside the world", () => {
  it("are saved with the page, kept in its history and restored", async () => {
    const era = await make("era", "First Era"), e = await make("event", "The Flood"), from = { era: era.id, year: 3 };
    await saveEntry(t.db, e.id, 1, { times: { from } });
    await saveEntry(t.db, e.id, 2, { times: { from: { era: era.id, year: 9 }, states: [{ id: crypto.randomUUID(), at: from, label: "Subsides" }] } });
    const [, second] = await listRevisions(t.db, e.id);
    await restoreRevision(t.db, second.id);
    expect((await getEntry(t.db, e.id))!.times).toEqual({ from });
  });
  it("take era names from the era's page", async () => {
    const era = await make("era", "The Long Quiet");
    await saveCalendar(t.db, universeId, { ...(await getCalendar(t.db, universeId)), eras: [{ id: era.id, years: null }] });
    await saveEntry(t.db, era.id, 1, { title: "The Longer Quiet" });
    await trashEntries(t.db, [era.id]);
    expect((await getCalendar(t.db, universeId)).eras).toMatchObject([{ id: era.id, title: "The Longer Quiet" }]);
  });
});

describe("the stories", () => {
  it("gather each piece's place, people and beats", async () => {
    const [piece, phase, series, who, moon, conv, thread] = await Promise.all([make("piece", "Low Water"), make("phase", "Phase One"), make("series", "Tides"), make("character", "Oda"), make("moon", "Pale"), make("convergence", "Flood week"), make("thread", "The missing bell")]);
    await facts(piece.id, "piece", { release: "2031-S2", status: "Drafting", medium: "Novel", headliner: true, title_style: "Neon" });
    await join(piece.id, "piece", "phase", phase.id); await join(piece.id, "piece", "series", series.id); await join(piece.id, "piece", "cast", who.id); await join(piece.id, "piece", "settings", moon.id);
    await join(conv.id, "convergence", "pieces", piece.id);
    await addBeat(t.db, universeId, { sourceId: thread.id, pieceId: piece.id, kind: "setup", spot: "Chapter 1", note: "Nobody rings it" });
    const second = await addBeat(t.db, universeId, { sourceId: thread.id, pieceId: piece.id, kind: "payoff", spot: "", note: "" });
    const s = await storyData(t.db, universeId);
    expect(s.pieces.find((p) => p.id === piece.id)).toMatchObject({ release: "2031-S2", stage: "Drafting", medium: "Novel", headliner: true, style: "Neon", phaseId: phase.id, seriesIds: [series.id], cast: [who.id], settings: [moon.id] });
    expect(s.convergences[0].pieces).toEqual([piece.id]);
    expect(s.threads[0].beats.map((b) => [b.kind, b.spot])).toEqual([["setup", "Chapter 1"], ["payoff", ""]]);
    expect((await linksOf(t.db, piece.id)).filter((l) => l.relation === "advances")).toHaveLength(2);

    await saveBeat(t.db, universeId, second, { pieceId: piece.id, kind: "development", spot: "", note: "Closer" });
    expect((await storyData(t.db, universeId)).threads[0].beats[1]).toMatchObject({ kind: "development", note: "Closer" });
    await removeBeat(t.db, second);
    expect((await storyData(t.db, universeId)).threads[0].beats).toHaveLength(1);
    await trashEntries(t.db, [piece.id, who.id]);
    const without = await storyData(t.db, universeId);
    expect(without.threads[0].beats).toEqual([]); expect(without.convergences[0].pieces).toEqual([]);
  });
  it("ignore a release date that isn't one", async () => { const p = await make("piece", "Someday"); await facts(p.id, "piece", { release: "soon" }); expect((await storyData(t.db, universeId)).pieces.find((x) => x.id === p.id)!.release).toBeNull(); });
  it("put a dated event in the region around its place, and with the people it names", async () => {
    const [region, system, world, event, faction, era] = await Promise.all([make("region", "The Shoal"), make("system", "Ebb"), make("world", "Brack"), make("event", "The Drowning"), make("faction", "The Pilots"), make("era", "Now")]);
    await join(system.id, "system", "Region", region.id); await join(world.id, "world", "Star system", system.id); await join(event.id, "event", "Where", world.id);
    await saveEntry(t.db, event.id, await version(event.id), { times: { from: { era: era.id, year: 1 } }, body: docOf({ type: "paragraph", content: [{ type: "mention", attrs: { id: faction.id, title: "The Pilots" } }] }) });
    const item = async (by: "region" | "faction") => (await chronology(t.db, universeId, by)).items.find((i) => i.id === event.id)!.lanes;
    expect((await item("region")).sort()).toEqual([region.id, system.id].sort());
    expect(await item("faction")).toEqual([faction.id]);
  });
});

describe("stages and other choices", () => {
  it("follow a rename, on every page that chose them", async () => {
    const a = await make("piece", "Renamed stage"), f = field("piece", "status");
    await facts(a.id, "piece", { status: "Drafting" });
    await saveField(t.db, universeId, f.id, { label: "Stage", secret: false, options: { ...f.options, choices: f.options.choices!.map((c) => (c === "Drafting" ? "In the forge" : c)) } });
    expect((await getEntry(t.db, a.id))!.fields[f.id]).toBe("In the forge");
    // Swapping two is a new order, not two new names
    await saveField(t.db, universeId, f.id, { label: "Stage", secret: false, options: { ...f.options, choices: ["Outline", "Idea", "In the forge", "Revising", "Done", "Released"] } });
    expect((await getEntry(t.db, a.id))!.fields[f.id]).toBe("In the forge");
  });
  it("can't be removed when the timelines read them", async () => { await removeField(t.db, field("piece", "release").id); expect((await getTypes(t.db, universeId)).find((x) => x.key === "piece")!.fields.some((f) => f.key === "release")).toBe(true); });
});

describe("production", () => {
  it("credits the creator once, links what they deliver, and adds up the money", async () => {
    const piece = await make("piece", "Bound Edition"), one = await make("creator", "Sample Artist"), art = await make("asset", "Cover");
    const [file] = await t.db.insert(assets).values({ entryId: art.id, kind: "image" }).returning();
    const base = { ask: "Cover art", amount: 45000, currency: "USD", status: "Briefed" as const, dueOn: "2031-02-01", note: "" };
    const id = await addCommission(t.db, universeId, piece.id, { ...base, creatorId: one.id });
    await addCommission(t.db, universeId, piece.id, { ...base, creatorId: one.id, amount: 1050, status: "Paid" });
    const worked = (await relationByKey(t.db, universeId, "worked_on")).id;
    expect(await t.db.select().from(links).where(and(eq(links.relationTypeId, worked), eq(links.targetId, piece.id), isNull(links.deletedAt)))).toHaveLength(1);
    await deliver(t.db, id, [file.id]);
    const p = await productionOf(t.db, universeId, piece.id);
    expect(p.commissions.find((c) => c.id === id)).toMatchObject({ status: "Delivered", files: [{ id: file.id }] });
    expect((await t.db.select().from(assets).where(eq(assets.id, file.id)))[0]).toMatchObject({ credit: "creator", creatorId: one.id });
    expect(totals(p.commissions)).toEqual([{ currency: "USD", paid: 1050, owed: 45000 }]);
    await saveCommission(t.db, universeId, id, { status: "Paid" });
    expect(totals((await productionOf(t.db, universeId, piece.id)).commissions)).toEqual([{ currency: "USD", paid: 46050, owed: 0 }]);
  });
  it("lists open tasks by date, and forgets them with their piece", async () => {
    const piece = await make("piece", "Task holder"), add = (title: string, dueOn: string | null) => addTask(t.db, universeId, piece.id, { title, dueOn, creatorId: null, status: "todo" });
    await add("Someday", null); const soon = await add("Later", "2031-05-01"); await add("Sooner", "2031-04-01");
    const open = async () => (await productionOf(t.db, universeId)).tasks.map((x) => x.title);
    expect(await open()).toEqual(["Sooner", "Later", "Someday"]);
    await saveTask(t.db, soon, { status: "done" });
    expect(await open()).toEqual(["Sooner", "Someday"]);
    expect((await productionOf(t.db, universeId, piece.id)).tasks).toHaveLength(3);
    await trashEntries(t.db, [piece.id]);
    expect(await open()).toEqual([]);
    await purge(t.db, { ids: [piece.id] });
    expect(await t.db.select().from(tasks).where(eq(tasks.entryId, piece.id))).toEqual([]);
    expect(await t.db.select().from(commissions).where(eq(commissions.entryId, piece.id))).toEqual([]);
    expect(await t.db.select().from(entries).where(eq(entries.id, piece.id))).toEqual([]);
  });
});
