import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { relationTypes } from "@/server/db/schema";
import { addLink, createEntry, saveEntry, trashEntries } from "@/server/world/entries";
import { namesOf, strangers } from "@/server/world/names";
import { getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { changeWork } from "@/server/world/work";
import { workChange } from "@/server/world/work-schemas";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string, types: EntryType[];
const type = (k: string) => types.find((x) => x.key === k)!, page = async (k: string, title: string) => (await createEntry(t.db, { universeId: u, typeId: type(k).id, title })).id;
beforeAll(async () => { t = await freshDatabase(); u = (await getUniverse(t.db)).id; types = await getTypes(t.db, u); });
afterAll(() => t.pool.end());

describe("two pages that have never met", () => {
  it("offers nothing until there are two pages worth joining", async () => { expect(await strangers(t.db, u, "a")).toBeNull(); await page("character", "Oru"); await page("inbox", "A loose thought"); expect(await strangers(t.db, u, "a")).toBeNull(); });
  it("offers a pair, the same one for the same seed, until something joins them", async () => {
    const other = await page("term", "Emberglass"), pair = await strangers(t.db, u, "a"); expect(pair!.map((p) => p.title).sort()).toEqual(["Emberglass", "Oru"]); expect((await strangers(t.db, u, "a"))!.map((p) => p.id)).toEqual(pair!.map((p) => p.id));
    const [any] = await t.db.select({ id: relationTypes.id }).from(relationTypes).where(eq(relationTypes.universeId, u)).limit(1); await addLink(t.db, { universeId: u, sourceId: other, targetId: pair!.find((p) => p.id !== other)!.id, relationTypeId: any.id }); expect(await strangers(t.db, u, "a")).toBeNull();
  });
});

describe("what new names learn from", () => {
  it("gives names and other names of the chosen types, and every name that's taken", async () => {
    const sela = await page("character", "Sela"); await saveEntry(t.db, sela, 1, { aliases: ["The Lamplighter"] }); const gone = await page("character", "Gone"); await trashEntries(t.db, [gone]);
    const got = await namesOf(t.db, u, { typeIds: [type("character").id] }); expect(got.like).toEqual(["Oru", "Sela", "The Lamplighter"]); expect(got.taken).toEqual(expect.arrayContaining(["Emberglass", "Sela"])); expect(got.taken).not.toContain("A loose thought"); expect(got.taken).not.toContain("Gone"); expect(got.words).toEqual([]);
  });
  it("gives a language's words with what they mean", async () => {
    const tongue = await page("language", "Tarnish"); await changeWork(t.db, u, workChange.parse({ op: "parts.add", parentId: tongue, type: "word", items: [{ id: crypto.randomUUID(), title: "skell", summary: "ember", fields: {} }] }));
    expect((await namesOf(t.db, u, { typeIds: [], languageId: tongue })).words).toEqual([{ title: "skell", meaning: "ember" }]);
  });
});
