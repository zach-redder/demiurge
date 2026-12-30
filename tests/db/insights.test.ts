import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { briefMarkdown } from "@/lib/brief";
import { entries, links, relationTypes, typeFields } from "@/server/db/schema";
import { insertSampleWorld } from "../../scripts/sample";
import { getEntry, saveEntry, setLinkField } from "@/server/world/entries";
import { briefOf, coverage, storyNews } from "@/server/world/insights";
import { addPiece, storyData } from "@/server/world/stories";
import { storyView } from "@/server/world/story-view";
import { getTypes, getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string;
beforeAll(async () => { t = await freshDatabase(); u = (await getUniverse(t.db)).id; await insertSampleWorld(t.db); });
afterAll(() => t.pool.end());
const idOf = async (title: string) => (await t.db.select({ id: entries.id }).from(entries).where(eq(entries.title, title)))[0].id;

describe("briefs", () => {
  it("carry the cast and places but never a secret or an author note", async () => {
    const id = await idOf("The Warden of Cinderwick"), ilse = await idOf("Ilse Varnholt");
    await saveEntry(t.db, ilse, (await getEntry(t.db, ilse))!.version, { authorNotes: "PRIVATE NOTE" });
    const brief = await briefOf(t.db, u, id), all = JSON.stringify(brief) + briefMarkdown(brief);
    expect(brief.cast.map((c) => c.title)).toContain("Ilse Varnholt");
    expect(all).toContain("Kiln warden");
    expect(all).toContain("Cover painting");
    expect(all).not.toContain("on purpose");
    expect(all).not.toContain("PRIVATE NOTE");
    expect(all).not.toContain("1800");
  });
  it("leave out every fact that is marked secret, linked ones too", async () => {
    const id = await idOf("The Warden of Cinderwick"), type = (await getTypes(t.db, u)).find((x) => x.key === "piece")!, field = (key: string) => type.fields.find((f) => f.key === key)!;
    const series = await idOf("Kiln Songs"), row = (await getEntry(t.db, id))!;
    const saved = await saveEntry(t.db, id, row.version, { fields: { ...row.fields, [field("logline").id]: "A logline", [field("pitch").id]: "A pitch" } });
    if (!saved.ok) throw new Error("not saved");
    await setLinkField(t.db, id, saved.version, field("series").id, [series]);
    const full = await briefOf(t.db, u, id), empty = { medium: "", release: null, logline: "", pitch: "", series: [], cast: [], settings: [] };
    for (const [key, none] of Object.entries(empty)) {
      expect(full[key as keyof typeof empty], `${key} shows while it isn't secret`).not.toEqual(none);
      await t.db.update(typeFields).set({ secret: true }).where(eq(typeFields.id, field(key).id));
      expect((await briefOf(t.db, u, id))[key as keyof typeof empty], key).toEqual(none);
      await t.db.update(typeFields).set({ secret: false }).where(eq(typeFields.id, field(key).id));
    }
  });
  it("leave out a connection made through a secret fact on the other page", async () => {
    const id = await idOf("The Warden of Cinderwick"), corin = await idOf("Corin Vale"), character = (await getTypes(t.db, u)).find((x) => x.key === "character")!;
    const [appears] = await t.db.select({ id: relationTypes.id }).from(relationTypes).where(eq(relationTypes.key, "appears_in"));
    const [secret] = await t.db.insert(typeFields).values({ typeId: character.id, label: "Secretly in", kind: "links", secret: true, options: { relationTypeId: appears.id } }).returning({ id: typeFields.id });
    expect((await briefOf(t.db, u, id)).cast.map((c) => c.title)).toContain("Corin Vale");
    await t.db.insert(links).values({ universeId: u, sourceId: corin, targetId: id, relationTypeId: appears.id, origin: "field", fieldId: secret.id });
    expect((await briefOf(t.db, u, id)).cast.map((c) => c.title)).not.toContain("Corin Vale");
  });
});
describe("coverage", () => {
  it("counts a story for every place around its setting, and lists what's left out", async () => {
    const c = await coverage(t.db, u), place = (n: string) => c.places.find((p) => p.title === n)!;
    expect(place("Harrowmere").total).toBeGreaterThan(5);
    expect(place("The Cinder Reach").total).toBe(c.pieces);
    expect(place("Cinderwick").total).toBe(0);
    expect(c.eras.map((e) => e.title)).toEqual(["The Long Kindling"]);
    const ilse = c.characters.find((x) => x.title === "Ilse Varnholt")!;
    expect(ilse.counts.reduce((a, b) => a + b)).toBe(ilse.total);
    expect(c.places.some((p) => p.title === "Old Salt Road")).toBe(false);
  });
});
describe("Home", () => {
  it("shows work under way, what's next and loose threads", async () => {
    const n = await storyNews(t.db, u, Date.UTC(2031, 5, 1));
    expect(n.next[0].title).toBe("Marshlight Radio One");
    expect(n.making.map((p) => p.stage)).not.toContain("Idea");
    expect(n.making.map((p) => p.stage)).not.toContain("Released");
    expect(n.threads.map((x) => x.title)).toEqual(["Who sells the sand"]);
  });
});
describe("a piece's own page", () => {
  it("knows its place in both orders and everyone's age", async () => {
    const v = await storyView(t.db, u, await idOf("The Warden of Cinderwick"), "piece");
    expect(v).toMatchObject({ kind: "piece", year: 3, era: "The Kiln Years", after: "The Sand Quarrel" });
    if (v?.kind === "piece") { expect(v.cast.find((c) => c.title === "Ilse Varnholt")?.age).toBe("21"); expect(v.beats).toHaveLength(3); expect(v.beats.map((b) => b.note), "a beat on a scene counts for its novel").toContain("Closer than last time."); }
  });
  it("has nothing to show for a page outside the stories", async () => expect(await storyView(t.db, u, await idOf("Harrowmere"), "moon")).toBeNull());
});
describe("a piece added on the slate", () => {
  it("lands where it was put", async () => {
    const phaseId = await idOf("Open Water"), id = await addPiece(t.db, u, { title: "Low Tide", release: "2036-S1", phaseId, medium: "Novel" });
    expect((await storyData(t.db, u)).pieces.find((p) => p.id === id)).toMatchObject({ release: "2036-S1", phaseId, medium: "Novel" });
  });
});
