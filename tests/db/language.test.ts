import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { links, relationTypes } from "@/server/db/schema";
import { addLink, createEntry, listRevisions, restoreFromTrash, trashEntries } from "@/server/world/entries";
import { languageOf } from "@/server/world/language";
import { searchEntries } from "@/server/world/search";
import { getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { changeWork, loadWork } from "@/server/world/work";
import { workChange, type WorkChange } from "@/server/world/work-schemas";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string, types: EntryType[], tongue: string;
const uuid = () => crypto.randomUUID(), type = (k: string) => types.find((x) => x.key === k)!, field = (k: string, f: string) => type(k).fields.find((x) => x.key === f)!.id, go = (c: WorkChange) => changeWork(t.db, u, workChange.parse(c));
const page = async (k: string, title: string) => (await createEntry(t.db, { universeId: u, typeId: type(k).id, title })).id, titles = async () => (await loadWork(t.db, u, tongue)).parts.filter((p) => p.parentId === tongue).map((p) => p.title);
beforeAll(async () => { t = await freshDatabase(); u = (await getUniverse(t.db)).id; types = await getTypes(t.db, u); tongue = await page("language", "Tarnish"); });
afterAll(() => t.pool.end());

describe("languages", () => {
  const items = ["skell", "vash", "lum"].map((title, i) => ({ id: uuid(), title, summary: `meaning ${i}`, fields: {} as Record<string, string> }));
  it("adds a whole list in order, each word with its meaning, facts and history", async () => {
    items[0].fields = { [field("word", "sound")]: "SKEL" }; await go({ op: "parts.add", parentId: tongue, type: "word", items });
    const { parts } = await loadWork(t.db, u, tongue); expect(await titles()).toEqual(["skell", "vash", "lum"]); expect(parts.find((p) => p.title === "skell")).toMatchObject({ summary: "meaning 0", parentId: tongue, key: "word", fields: { [field("word", "sound")]: "SKEL" } }); expect(await listRevisions(t.db, items[0].id)).toHaveLength(1);
  });
  it("adds nothing twice when the same request arrives again", async () => { await go({ op: "parts.add", parentId: tongue, type: "word", items }); expect(await titles()).toHaveLength(3); expect(await t.db.select().from(links).where(eq(links.targetId, tongue))).toHaveLength(3); });
  it("puts a second list after the first", async () => { await go({ op: "parts.add", parentId: tongue, type: "phrase", items: [{ id: uuid(), title: "Vash na", summary: "Good night" }] }); expect(await titles()).toEqual(["skell", "vash", "lum", "Vash na"]); });
  it("adds all of a list or none of it", async () => { await expect(go({ op: "parts.add", parentId: uuid(), type: "word", items: [{ id: uuid(), title: "x", summary: "" }] })).rejects.toThrow(); await expect(go({ op: "parts.add", parentId: tongue, type: "nothing", items: [{ id: uuid(), title: "x", summary: "" }] })).rejects.toThrow(); expect(await titles()).toHaveLength(4); expect((await searchEntries(t.db, u, { q: "x", fuzzy: false })).items.filter((i) => i.title === "x")).toEqual([]); });
  it("finds a word by name with its meaning, for linking it in text", async () => { expect((await searchEntries(t.db, u, { q: "skell" })).items[0]).toMatchObject({ title: "skell", summary: "meaning 0" }); });
  it("says how much there is and who speaks it", async () => {
    const folk = await page("culture", "Kiln folk"), [speaks] = await t.db.select({ id: relationTypes.id }).from(relationTypes).where(eq(relationTypes.key, "speaks")); await addLink(t.db, { universeId: u, sourceId: folk, targetId: tongue, relationTypeId: speaks.id });
    const v = await languageOf(t.db, tongue); expect([v.words, v.phrases, v.some.length, v.speakers.map((s) => s.title)]).toEqual([3, 1, 3, ["Kiln folk"]]);
    await trashEntries(t.db, [items[1].id, folk]); expect(await languageOf(t.db, tongue)).toMatchObject({ words: 2, speakers: [] });
  });
  it("goes to the trash and comes back whole", async () => { await trashEntries(t.db, [tongue]); expect((await searchEntries(t.db, u, { q: "lum" })).items).toEqual([]); await restoreFromTrash(t.db, tongue); expect(await titles()).toEqual(["skell", "lum", "Vash na"]); });
});
