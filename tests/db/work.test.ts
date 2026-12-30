import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { docOf, paragraph } from "@/lib/doc";
import { entries, entryTypes, typeFields, universes, writingDays } from "@/server/db/schema";
import { createEntry, getEntry, linksOf, listRevisions, listTrash, mergeInto, purge, restoreFromTrash, restoreRevision, saveEntry, trashEntries } from "@/server/world/entries";
import { exportFiles } from "@/server/world/export";
import { searchEntries } from "@/server/world/search";
import { addBeat, storyData } from "@/server/world/stories";
import { getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { changeWork, loadWork, workTexts } from "@/server/world/work";
import { workChange, type WorkChange } from "@/server/world/work-schemas";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, universeId: string, types: EntryType[];
beforeAll(async () => { t = await freshDatabase(); universeId = (await getUniverse(t.db)).id; types = await getTypes(t.db, universeId); });
afterAll(() => t.pool.end());

const uuid = () => crypto.randomUUID(), type = (key: string) => types.find((x) => x.key === key)!, field = (k: string, f: string) => type(k).fields.find((x) => x.key === f)!.id;
const page = async (key: string, title: string) => (await createEntry(t.db, { universeId, typeId: type(key).id, title })).id;
const go = (c: WorkChange) => changeWork(t.db, universeId, workChange.parse(c));
const add = async (parentId: string, key: string, title: string, more: Partial<Extract<WorkChange, { op: "part.add" }>> = {}) => { const id = uuid(); await go({ op: "part.add", id, parentId, type: key, title, ...more }); return id; };
const load = (id: string) => loadWork(t.db, universeId, id);
const tree = async (id: string) => { const { parts } = await load(id), show = (parent: string): string => parts.filter((p) => p.parentId === parent).map((p) => { const kids = show(p.id); return p.title + (kids && `(${kids})`); }).join(" "); return show(id); };
const write = async (id: string, text: string, day?: string) => { const now = (await getEntry(t.db, id))!; await saveEntry(t.db, id, now.version, { body: docOf(paragraph(text)) }, "edit", day); };

describe("a binder", () => {
  it("keeps chapters and scenes in order, and moves them", async () => {
    const book = await page("piece", "Binder"), one = await add(book, "chapter", "One"), two = await add(book, "chapter", "Two");
    const a = await add(one, "scene", "a"), b = await add(one, "scene", "b"); await add(one, "scene", "c", { index: 1 });
    expect(await tree(book)).toBe("One(a c b) Two");
    await go({ op: "part.move", id: b, parentId: one, index: 0 }); expect(await tree(book)).toBe("One(b a c) Two");
    await go({ op: "part.move", id: a, parentId: two, index: 0 }); expect(await tree(book)).toBe("One(b c) Two(a)");
    await go({ op: "part.move", id: two, parentId: book, index: 0 }); expect(await tree(book)).toBe("Two(a) One(b c)");
  });
  it("refuses to put something inside itself, or inside what isn't there", async () => {
    const site = await page("piece", "Site"), top = await add(site, "web_page", "Top"), low = await add(top, "web_page", "Low");
    await expect(go({ op: "part.move", id: top, parentId: low, index: 0 })).rejects.toThrow();
    await expect(go({ op: "part.move", id: top, parentId: top, index: 0 })).rejects.toThrow();
    await expect(go({ op: "part.move", id: top, parentId: uuid(), index: 0 })).rejects.toThrow();
    expect(await tree(site)).toBe("Top(Low)");
  });
  it("adds the same part only once, however often it's sent", async () => {
    const book = await page("piece", "Twice"), id = uuid(), c: WorkChange = { op: "part.add", id, parentId: book, type: "scene", title: "Once" };
    await go(c); await go(c); expect(await tree(book)).toBe("Once");
  });
  it("keeps many moves at once in one piece", async () => {
    const book = await page("piece", "Busy"), ids = await Promise.all(Array.from({ length: 8 }, (_, i) => add(book, "scene", `s${i}`)));
    await Promise.all(ids.map((id, i) => go({ op: "part.move", id, parentId: book, index: i % 3 })));
    const { parts } = await load(book), mine = parts.filter((p) => p.parentId === book);
    expect(mine).toHaveLength(8); expect(mine.map((p) => p.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
});

describe("trash", () => {
  it("takes the parts along, and brings back only what went with it", async () => {
    const book = await page("piece", "Trashed"), one = await add(book, "chapter", "One"), a = await add(one, "scene", "a"); await add(one, "scene", "b");
    await trashEntries(t.db, [a]); await trashEntries(t.db, [book]);
    expect(await getEntry(t.db, one)).toBeNull();
    expect((await listTrash(t.db, universeId)).map((e) => e.title)).toEqual(["Trashed", "a"]);
    await restoreFromTrash(t.db, book); expect(await tree(book)).toBe("One(b)");
    await restoreFromTrash(t.db, a); expect(await tree(book)).toBe("One(a b)");
  });
  it("brings back what a part was in, when only the part is restored", async () => {
    const book = await page("piece", "Shell"), one = await add(book, "chapter", "One"), a = await add(one, "scene", "a"); await add(one, "scene", "b");
    await trashEntries(t.db, [book]); await restoreFromTrash(t.db, a);
    expect(await tree(book)).toBe("One(a)");
  });
  it("deletes the parts for good with their piece, and nothing else", async () => {
    const book = await page("piece", "Gone"), a = await add(book, "scene", "a"), other = await page("character", "Bystander");
    await write(a, "some words", "2026-01-02"); await trashEntries(t.db, [book]); await purge(t.db, { ids: [book] });
    expect(await t.db.select().from(entries).where(eq(entries.id, a))).toHaveLength(0); expect(await t.db.select().from(writingDays).where(eq(writingDays.entryId, a))).toHaveLength(0);
    expect(await getEntry(t.db, other)).not.toBeNull();
  });
});

describe("merging", () => {
  it("hands over what's inside a page and what it gathers", async () => {
    const from = await page("piece", "Merged"), to = await page("piece", "Kept"), who = await page("world", "Shown"); await add(to, "scene", "old"); await add(await add(from, "chapter", "One"), "scene", "a"); await go({ op: "pick.add", id: uuid(), sourceId: from, targetId: who, slot: "gallery" });
    await mergeInto(t.db, from, to); expect(await tree(to)).toBe("old One(a)"); expect((await load(to)).picks.map((p) => p.targetId)).toEqual([who]);
  });
  it("won't merge a page into something inside it", async () => {
    const book = await page("piece", "Outer"), a = await add(book, "scene", "a"); await expect(mergeInto(t.db, book, a)).rejects.toThrow(/inside/); expect(await tree(book)).toBe("a");
  });
});

describe("a copy", () => {
  it("has the text, facts and links of the first, and its own history", async () => {
    const book = await page("piece", "Drafts"), who = await page("character", "Teller"), a = await add(book, "scene", "a", { fields: { [field("scene", "goal")]: "Leave" }, links: { [field("scene", "pov")]: [who] } });
    await write(a, "First words"); const copy = uuid(); await go({ op: "part.copy", id: a, newId: copy, title: "a again" });
    expect(await tree(book)).toBe("a a again");
    const now = (await getEntry(t.db, copy))!; expect(now.bodyText).toBe("First words"); expect(now.fields[field("scene", "goal")]).toBe("Leave");
    expect((await linksOf(t.db, copy)).filter((l) => l.origin === "field").map((l) => `${l.relation} ${l.entry.title}`)).toEqual(["seen through Teller"]);
    await write(copy, "Other words"); expect((await getEntry(t.db, a))!.bodyText).toBe("First words"); expect((await listRevisions(t.db, copy)).map((r) => r.version)).toEqual([3, 2, 1]);
  });
});

describe("words", () => {
  it("are counted for the piece, and by the owner's day", async () => {
    const book = await page("piece", "Counted"), a = await add(book, "scene", "a"), b = await add(book, "scene", "b");
    await write(a, "one two three", "2026-03-01"); await write(a, "one two three four five", "2026-03-01"); await write(b, "six", "2026-03-02"); await write(a, "one", "2026-03-02");
    const w = await load(book);
    expect(w.parts.filter((p) => p.parentId).map((p) => p.words)).toEqual([1, 1]);
    expect(w.days).toEqual([{ day: "2026-03-01", words: 5 }, { day: "2026-03-02", words: -3 }]);
    expect((await storyData(t.db, universeId)).pieces.find((p) => p.id === book)!.words).toBe(2);
  });
});

describe("what a piece gathers", () => {
  it("keeps lists apart and in order, without owning the pages", async () => {
    const book = await page("piece", "Guide"), a = await page("world", "Aa"), b = await page("world", "Bb"), one = uuid(), two = uuid(), shown = uuid();
    await go({ op: "pick.add", id: one, sourceId: book, targetId: a, slot: "chapter" }); await go({ op: "pick.add", id: two, sourceId: book, targetId: b, slot: "chapter" }); await go({ op: "pick.add", id: shown, sourceId: book, targetId: a, slot: "gallery" });
    await go({ op: "pick.order", sourceId: book, slot: "chapter", ids: [two, one] }); await go({ op: "pick.save", id: two, note: "Start here" });
    const { picks } = await load(book); expect(picks.filter((p) => p.slot === "chapter").map((p) => [p.targetId, p.note])).toEqual([[b, "Start here"], [a, ""]]);
    await go({ op: "pick.remove", id: two }); expect((await load(book)).picks).toHaveLength(2); await go({ op: "pick.restore", id: two }); expect((await load(book)).picks).toHaveLength(3);
    await trashEntries(t.db, [book]); expect(await getEntry(t.db, a)).not.toBeNull();
    expect((await linksOf(t.db, a)).some((l) => l.relation === "gathered in")).toBe(false);
  });
});

describe("the rest of the site", () => {
  it("counts a beat in a scene for its piece", async () => {
    const book = await page("piece", "Beaten"), scene = await add(await add(book, "chapter", "One"), "scene", "The dock"), thread = await page("thread", "Rope");
    await addBeat(t.db, universeId, { sourceId: thread, pieceId: scene, kind: "setup", spot: "", note: "" });
    const s = await storyData(t.db, universeId); expect(s.threads.find((x) => x.id === thread)!.beats).toMatchObject([{ pieceId: book, partId: scene, partTitle: "The dock" }]);
    expect((await load(book)).beats).toMatchObject([{ partId: scene, kind: "setup", source: { title: "Rope" } }]);
  });
  it("finds a scene by its words, but doesn't list scenes among pages", async () => {
    const book = await page("piece", "Findable"), a = await add(book, "scene", "Quiet"); await write(a, "a marmalade lighthouse");
    expect((await searchEntries(t.db, universeId, { q: "marmalade" })).items.map((e) => e.id)).toEqual([a]);
    expect((await searchEntries(t.db, universeId, { limit: 200 })).items.some((e) => e.id === a)).toBe(false);
  });
  it("keeps workspace settings in the history", async () => {
    const id = await page("piece", "Framed"), save = async (work: object) => saveEntry(t.db, id, (await getEntry(t.db, id))!.version, { work });
    await save({ frame: "window" }); await save({ reading: "rtl" }); expect((await getEntry(t.db, id))!.work).toEqual({ frame: "window", reading: "rtl" });
    const second = (await listRevisions(t.db, id)).find((r) => r.version === 2)!; await restoreRevision(t.db, second.id); expect((await getEntry(t.db, id))!.work).toEqual({ frame: "window" });
  });
  it("is in the export, with what each part belongs to", async () => {
    const book = await page("piece", "Exported"), a = await add(book, "scene", "Scene for export"); await write(a, "Hello there");
    const file = (await exportFiles(t.db)).find((f) => f.name.endsWith("Scene for export.md")) as { text: string };
    expect(file.text).toContain("part of: \"[[Exported]]\""); expect(file.text).toContain("Hello there"); expect((await workTexts(t.db, book))[a]).toMatchObject({ type: "doc" });
  });
  it("gives an older universe the new types, and keeps the mediums its owner changed", async () => {
    const old = await freshDatabase("old_work");
    try {
      const u = await getUniverse(old.db), medium = async () => (await old.db.select().from(typeFields).where(and(eq(typeFields.key, "medium"))))[0];
      await old.db.delete(entryTypes).where(eq(entryTypes.key, "scene")); await old.db.update(typeFields).set({ options: { choices: ["Novel", "Opera"] } }).where(eq(typeFields.id, (await medium()).id)); await old.db.update(universes).set({ starterVersion: 3 });
      await getUniverse(old.db); expect((await getTypes(old.db, u.id)).filter((x) => x.key === "scene")).toHaveLength(1); expect((await medium()).options.choices).toEqual(["Novel", "Opera"]); expect((await medium()).options.workspaces).toMatchObject({ Novel: "manuscript" });
    } finally { await old.pool.end(); }
  });
});
