import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { docOf, paragraph } from "@/lib/doc";
import { addFlag, flagsOf, listFlags, resolveFlag } from "@/server/world/flags";
import { createEntry, saveEntry, setLinkField, setTags, trashEntries } from "@/server/world/entries";
import { homeData } from "@/server/world/home";
import { graph, listTags, searchEntries, toQuery } from "@/server/world/search";
import { getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, universeId: string, types: EntryType[];
const ids: Record<string, string> = {};
const type = (key: string) => types.find((x) => x.key === key)!;
beforeAll(async () => {
  t = await freshDatabase();
  universeId = (await getUniverse(t.db)).id;
  types = await getTypes(t.db, universeId);
  const add = async (name: string, key: string, more = {}) => { ids[name] = (await createEntry(t.db, { universeId, typeId: type(key).id, title: name, useTemplate: false, ...more })).id; };
  await add("Harrowmere", "moon", { aliases: ["The Lamp"], summary: "A marsh moon.", canon: "Canon" });
  await add("Harrow Gate", "gate");
  await add("Ilse Varnholt", "character", { body: docOf(paragraph("She was born on the moon Harrowmere, where peat fires burn.")) });
  await add("Quill", "character", { body: docOf(paragraph("Burning letters was a habit.")) });
  await add("50% proof_x", "term");
  await add("Loose thought about fires", "inbox");
  await setLinkField(t.db, ids["Ilse Varnholt"], 1, type("character").fields.find((f) => f.label === "Homeworld")!.id, [ids.Harrowmere]);
  await setTags(t.db, universeId, ids.Harrowmere, ["Cold", "Glass"]);
  await setTags(t.db, universeId, ids["Harrow Gate"], ["cold"]);
});
afterAll(() => t.pool.end());
const names = async (f: Parameters<typeof searchEntries>[2]) => (await searchEntries(t.db, universeId, f)).items.map((e) => e.title);

describe("search", () => {
  it("puts names first, then text", async () => {
    expect((await names({ q: "harrow" })).slice(0, 2).sort()).toEqual(["Harrow Gate", "Harrowmere"]);
    expect(await names({ q: "Harrowmere" })).toEqual(["Harrowmere", "Ilse Varnholt", "Harrow Gate"]); // The last is only a near miss
  });
  it("finds aliases, word forms, half-typed words and misspellings", async () => {
    expect(await names({ q: "lamp" })).toEqual(["Harrowmere"]);
    expect(await names({ q: "burned" })).toEqual(expect.arrayContaining(["Ilse Varnholt", "Quill"]));
    expect(await names({ q: "varnh" })).toEqual(["Ilse Varnholt"]);
    expect(await names({ q: "Harowmere" })).toContain("Harrowmere");
  });
  it("shows where in the text it matched", async () => {
    const hit = (await searchEntries(t.db, universeId, { q: "peat" })).items[0];
    expect(hit.excerpt).toContain("⟦peat⟧");
  });
  it.each(["'", "a & | !", "(((", "50%", "_x", "\\", ":*", "  "])("copes with %s", async (q) => { await expect(names({ q })).resolves.toBeInstanceOf(Array); });
  it("treats % and _ as themselves", async () => {
    expect(await names({ q: "50%" })).toEqual(["50% proof_x"]);
    expect(toQuery("O'Neil & co")).toBe("O & Neil & co:*");
  });
  it("filters by type, tag, status and links, together", async () => {
    expect(await names({ type: [type("character").id], sort: "title" })).toEqual(["Ilse Varnholt", "Quill"]);
    expect((await names({ tag: ["COLD"] })).sort()).toEqual(["Harrow Gate", "Harrowmere"]);
    expect(await names({ tag: ["cold", "glass"] })).toEqual(["Harrowmere"]);
    expect(await names({ canon: ["Canon"] })).toEqual(["Harrowmere"]);
    expect(await names({ linksTo: ids.Harrowmere })).toEqual(["Ilse Varnholt"]);
    expect(await names({ linksTo: ids.Harrowmere, type: [type("moon").id] })).toEqual([]);
  });
  it("keeps inbox notes out unless asked, and pages through results", async () => {
    expect(await names({ q: "loose thought" })).toEqual([]);
    expect(await names({ type: [type("inbox").id] })).toEqual(["Loose thought about fires"]);
    const first = await searchEntries(t.db, universeId, { sort: "title", limit: 2 }), next = await searchEntries(t.db, universeId, { sort: "title", limit: 2, offset: 2 });
    expect(first.total).toBe(5);
    expect(new Set([...first.items, ...next.items].map((e) => e.id)).size).toBe(4);
  });
  it("counts tags", async () => { expect(await listTags(t.db, universeId)).toEqual([{ name: "Cold", count: 2 }, { name: "Glass", count: 1 }]); });
});

describe("graph", () => {
  it("shows the whole web, or one entry's neighbors", async () => {
    const all = await graph(t.db, universeId), near = await graph(t.db, universeId, ids.Harrowmere);
    expect(all.nodes).toHaveLength(5);
    expect(near.nodes.map((n) => n.title).sort()).toEqual(["Harrowmere", "Ilse Varnholt"]);
    expect(near.edges).toHaveLength(1);
    expect(near.nodes.every((n) => n.degree === 1)).toBe(true);
  });
});

describe("flags", () => {
  it("follow their words, are listed by kind and section, and resolve", async () => {
    const id = "11111111-1111-4111-8111-111111111111", mark = [{ type: "flag", attrs: { id } }];
    await addFlag(t.db, { id, entryId: ids.Quill, kind: "check", note: "Is it?", place: "text", quote: "Burning" });
    await saveEntry(t.db, ids.Quill, 1, { body: docOf({ type: "paragraph", content: [{ type: "text", text: "Burning old letters", marks: mark }] }) });
    expect((await flagsOf(t.db, ids.Quill))[0].quote).toBe("Burning old letters");
    expect(await listFlags(t.db, universeId, { kind: "check", section: "characters" })).toHaveLength(1);
    expect(await listFlags(t.db, universeId, { kind: "idea" })).toEqual([]);
    expect((await homeData(t.db, universeId)).flags).toBe(1);
    await resolveFlag(t.db, id);
    expect(await flagsOf(t.db, ids.Quill)).toEqual([]);
  });
});

it("home gathers recent work and the inbox count, without trash", async () => {
  await trashEntries(t.db, [ids["50% proof_x"]]);
  const home = await homeData(t.db, universeId);
  expect(home).toMatchObject({ inbox: 1, total: 4, rediscover: null });
  expect(home.recent[0].title).toBe("Quill");
});
