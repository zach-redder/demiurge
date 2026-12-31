import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { docOf, paragraph, type Doc } from "@/lib/doc";
import { entries, links, revisions } from "@/server/db/schema";
import { addLink, createEntry, getEntry, linksOf, listRevisions, mergeInto, purge, removeLink, restoreFromTrash, restoreRevision, saveEntry, setLinkField, setTags, tagsOf, trashEntries, withCurrentTitles } from "@/server/world/entries";
import { getRelations, getTypes, getUniverse, type EntryType } from "@/server/world/universe";
import { starterTypes } from "@/server/world/starter";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, universeId: string, types: EntryType[];
beforeAll(async () => {
  t = await freshDatabase();
  // Two first visits at once
  const [a, b] = await Promise.all([getUniverse(t.db), getUniverse(t.db)]);
  expect(a.id).toBe(b.id);
  universeId = a.id;
  types = await getTypes(t.db, universeId);
});
afterAll(() => t.pool.end());

const type = (key: string) => types.find((x) => x.key === key)!;
const field = (key: string, label: string) => type(key).fields.find((f) => f.label === label)!;
const make = (title: string, key = "term", more = {}) => createEntry(t.db, { universeId, typeId: type(key).id, title, ...more });
const naming = (...targets: { id: string; title: string }[]): Doc =>
  docOf({ type: "paragraph", content: targets.flatMap((e) => [{ type: "text", text: "See " }, { type: "mention", attrs: { id: e.id, title: e.title } }, { type: "text", text: ". " }]) });
const save = async (id: string, patch: Parameters<typeof saveEntry>[3]) => saveEntry(t.db, id, (await getEntry(t.db, id))!.version, patch);

describe("starting types", () => {
  it("come with fields that point at real types and relations", async () => {
    const relations = new Set((await getRelations(t.db, universeId)).map((r) => r.id)), ids = new Set(types.map((x) => x.id));
    expect(types).toHaveLength(66);
    const defined = new Map(starterTypes.flatMap((x) => (x.fields ?? []).map((f) => [`${x.key} ${f.label}`, f.to?.length])));
    for (const [type, f] of types.flatMap((x) => x.fields.map((f) => [x.key, f] as const)).filter(([, x]) => x.kind === "link" || x.kind === "links")) {
      expect(relations.has(f.options.relationTypeId!), f.label).toBe(true);
      expect(f.options.typeIds!.every((i) => ids.has(i)), f.label).toBe(true); expect(f.options.typeIds!.length, `${type} ${f.label}`).toBe(defined.get(`${type} ${f.label}`)); // None means any page
    }
  });
});

describe("mentions", () => {
  it("become links with their sentence, and backlinks on the other side", async () => {
    const moon = await make("Harrowmere", "moon"), note = await make("Marsh gas");
    await save(note.id, { body: naming(moon) });
    const [back] = await linksOf(t.db, moon.id);
    expect(back).toMatchObject({ outgoing: false, relation: "mentioned in", origin: "mention", contexts: ["See Harrowmere."], entry: { id: note.id } });
    expect((await linksOf(t.db, note.id))[0]).toMatchObject({ outgoing: true, relation: "mentions" });
  });
  it("follow the text: added, kept and removed", async () => {
    const [a, b, c, page] = [await make("A"), await make("B"), await make("C"), await make("Page")];
    await save(page.id, { body: naming(a, b) });
    const kept = (await linksOf(t.db, page.id)).find((l) => l.entry.id === b.id)!.id;
    await save(page.id, { body: naming(b, c) });
    const now = await linksOf(t.db, page.id);
    expect(now.map((l) => l.entry.title)).toEqual(["B", "C"]);
    expect(now[0].id).toBe(kept);
    await save(page.id, { body: null });
    expect(await linksOf(t.db, page.id)).toEqual([]);
  });
  it("survive renaming, and the text shows the new name", async () => {
    const place = await make("Old name"), page = await make("Page", "term", {});
    await save(page.id, { body: naming(place) });
    await save(place.id, { title: "New name" });
    const body = await withCurrentTitles(t.db, (await getEntry(t.db, page.id))!.body);
    expect(body!.content![0].content![1].attrs).toMatchObject({ title: "New name", missing: false });
  });
  it("ignore made-up ids and self mentions", async () => {
    const page = await make("Page");
    await save(page.id, { body: naming(page, { id: "00000000-0000-4000-8000-000000000000", title: "Nobody" }) });
    expect(await linksOf(t.db, page.id)).toEqual([]);
  });
});

describe("link fields", () => {
  it("live only in the links table and read well from both ends", async () => {
    const ilse = await make("Ilse", "character"), home = await make("Home moon", "moon"), guild = await make("Glaziers", "faction");
    let v = ilse.version;
    const home1 = await setLinkField(t.db, ilse.id, v, field("character", "Homeworld").id, [home.id]);
    expect(home1).toMatchObject({ ok: true, version: ++v });
    expect((await getEntry(t.db, ilse.id))!.fields).toEqual({});
    expect((await linksOf(t.db, home.id))[0]).toMatchObject({ relation: "homeworld of", entry: { title: "Ilse" } });
    // "Leaders" is a backwards field: the people named there lead the faction.
    await setLinkField(t.db, guild.id, guild.version, field("faction", "Leaders").id, [ilse.id]);
    expect((await linksOf(t.db, guild.id))[0].relation).toBe("led by");
    expect((await linksOf(t.db, ilse.id)).find((l) => l.entry.id === guild.id)!.relation).toBe("leads");
  });
  it("hold one or many as the field says, in order", async () => {
    const who = await make("Who", "character"), [a, b] = [await make("W1", "world"), await make("W2", "world")], [f, g] = [await make("F1", "faction"), await make("F2", "faction")];
    await setLinkField(t.db, who.id, 1, field("character", "Homeworld").id, [a.id, b.id]);
    await setLinkField(t.db, who.id, 2, field("character", "Member of").id, [g.id, f.id, g.id]);
    const now = await linksOf(t.db, who.id);
    expect(now.map((l) => l.entry.title)).toEqual(["W1", "F2", "F1"]);
  });
});

describe("saving", () => {
  it("refuses to overwrite a newer version", async () => {
    const e = await make("Shared");
    expect(await saveEntry(t.db, e.id, 1, { summary: "first" })).toMatchObject({ ok: true, version: 2 });
    expect(await saveEntry(t.db, e.id, 1, { summary: "second" })).toEqual({ ok: false, conflict: true, version: 2 });
    expect((await getEntry(t.db, e.id))!.summary).toBe("first");
  });
  it("lets exactly one of two simultaneous saves through", async () => {
    const e = await make("Race");
    const results = await Promise.all(["x", "y", "z"].map((summary) => saveEntry(t.db, e.id, 1, { summary })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
  it("merges field values and drops cleared ones", async () => {
    const e = await make("Fields", "character"), [p, o] = [field("character", "Pronouns").id, field("character", "Occupation").id];
    await save(e.id, { fields: { [p]: "she/her" } });
    await save(e.id, { fields: { [o]: "Warden" } });
    expect((await getEntry(t.db, e.id))!.fields).toEqual({ [p]: "she/her", [o]: "Warden" });
    await save(e.id, { fields: { [p]: "" } });
    expect((await getEntry(t.db, e.id))!.fields).toEqual({ [o]: "Warden" });
  });
  it("undoes everything when any part fails", async () => {
    const e = await make("Whole");
    await expect(t.db.transaction(async (tx) => { await saveEntry(tx, e.id, 1, { summary: "half" }); throw new Error("stop"); })).rejects.toThrow("stop");
    expect(await getEntry(t.db, e.id)).toMatchObject({ version: 1, summary: "" });
    expect(await listRevisions(t.db, e.id)).toHaveLength(1);
  });
});

describe("history", () => {
  it("writes every save and restores text, fields and links as a new version", async () => {
    const [who, one, two] = [await make("Before", "character"), await make("One", "world"), await make("Two", "world")], home = field("character", "Homeworld").id;
    await setLinkField(t.db, who.id, 1, home, [one.id]);
    await save(who.id, { title: "After", body: naming(two) });
    await setLinkField(t.db, who.id, 3, home, [two.id]);
    const history = await listRevisions(t.db, who.id);
    expect(history.map((r) => r.version)).toEqual([4, 3, 2, 1]);
    const back = await restoreRevision(t.db, history.find((r) => r.version === 2)!.id);
    expect(back).toMatchObject({ title: "Before", version: 5 });
    expect((await linksOf(t.db, who.id)).map((l) => [l.origin, l.entry.title])).toEqual([["field", "One"]]);
    // And undo the restore
    await restoreRevision(t.db, history[0].id);
    expect((await linksOf(t.db, who.id)).map((l) => l.entry.title).sort()).toEqual(["Two", "Two"]);
  });
});

describe("trash", () => {
  it("hides an entry and its links, and brings both back", async () => {
    const [a, b] = [await make("Kept"), await make("Binned")];
    await save(a.id, { body: naming(b) });
    await trashEntries(t.db, [b.id]);
    expect(await getEntry(t.db, b.id)).toBeNull();
    expect(await linksOf(t.db, a.id)).toEqual([]);
    await expect(saveEntry(t.db, b.id, 1, { title: "x" })).rejects.toThrow(/trash/);
    // Editing the other page while its target is in the trash must not lose the link
    await save(a.id, { body: docOf(...naming(b).content!, paragraph("More.")) });
    await restoreFromTrash(t.db, b.id);
    expect((await linksOf(t.db, a.id))[0].entry.title).toBe("Binned");
  });
  it("only deletes for good what is already in the trash", async () => {
    const [a, old] = [await make("Live"), await make("Old")];
    await save(a.id, { body: naming(old) });
    await purge(t.db, { ids: [a.id] });
    expect(await getEntry(t.db, a.id)).not.toBeNull();
    await trashEntries(t.db, [old.id]);
    await purge(t.db, { olderThanDays: 30 });
    expect(await t.db.select().from(entries).where(eq(entries.id, old.id))).toHaveLength(1);
    await t.db.update(entries).set({ deletedAt: new Date(Date.now() - 31 * 86_400_000) }).where(eq(entries.id, old.id));
    await purge(t.db, { olderThanDays: 30 });
    expect(await t.db.select().from(entries).where(eq(entries.id, old.id))).toEqual([]);
    expect(await t.db.select().from(links).where(eq(links.targetId, old.id))).toEqual([]);
    expect(await t.db.select().from(revisions).where(eq(revisions.entryId, old.id))).toEqual([]);
  });
});

describe("links by hand, tags and merging", () => {
  it("adds, updates and removes a link", async () => {
    const [a, b] = [await make("X"), await make("Y")], relation = (await getRelations(t.db, universeId)).find((r) => r.key === "causes")!;
    const input = { universeId, sourceId: a.id, targetId: b.id, relationTypeId: relation.id };
    await addLink(t.db, input);
    await addLink(t.db, { ...input, note: "in year 3" });
    const rows = await linksOf(t.db, b.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ relation: "caused by", note: "in year 3" });
    await removeLink(t.db, rows[0].id);
    expect(await linksOf(t.db, b.id)).toEqual([]);
    await expect(addLink(t.db, { ...input, targetId: a.id })).rejects.toThrow(/itself/);
  });
  it("treats tags as the same whatever their case", async () => {
    const [a, b] = [await make("T1"), await make("T2")];
    await setTags(t.db, universeId, a.id, ["Glass", " glass ", "Cold  water"]);
    await setTags(t.db, universeId, b.id, ["GLASS"]);
    expect((await tagsOf(t.db, [a.id])).map((x) => x.name)).toEqual(["Cold water", "Glass"].sort());
    expect((await tagsOf(t.db, [b.id]))[0].name).toBe((await tagsOf(t.db, [a.id])).find((x) => /glass/i.test(x.name))!.name);
  });
  it("merges a note without losing its text, tags or links", async () => {
    const [target, moon] = [await make("Target", "term", { body: docOf(paragraph("Start.")) }), await make("Moonlet", "moon")];
    const note = await make("Idea", "inbox", { body: naming(moon) });
    await setTags(t.db, universeId, note.id, ["loose"]);
    await mergeInto(t.db, note.id, target.id);
    const now = (await getEntry(t.db, target.id))!;
    expect(now.bodyText).toBe("Start.\nSee Moonlet. ");
    expect((await tagsOf(t.db, [target.id])).map((x) => x.name)).toEqual(["loose"]);
    expect((await linksOf(t.db, moon.id)).map((l) => l.entry.title)).toEqual(["Target"]);
    expect(await t.db.select().from(entries).where(and(eq(entries.id, note.id), isNull(entries.deletedAt)))).toEqual([]);
  });
});
