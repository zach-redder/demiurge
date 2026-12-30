import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { briefMarkdown } from "@/lib/brief";
import { entries } from "@/server/db/schema";
import { insertSampleWorld } from "../../scripts/sample";
import { getEntry, saveEntry } from "@/server/world/entries";
import { briefOf, coverage, storyNews } from "@/server/world/insights";
import { addPiece, storyData } from "@/server/world/stories";
import { storyView } from "@/server/world/story-view";
import { getUniverse } from "@/server/world/universe";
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
    if (v?.kind === "piece") { expect(v.cast.find((c) => c.title === "Ilse Varnholt")?.age).toBe("21"); expect(v.beats).toHaveLength(2); }
  });
  it("has nothing to show for a page outside the stories", async () => expect(await storyView(t.db, u, await idOf("Harrowmere"), "moon")).toBeNull());
});
describe("a piece added on the slate", () => {
  it("lands where it was put", async () => {
    const phaseId = await idOf("Open Water"), id = await addPiece(t.db, u, { title: "Low Tide", release: "2036-S1", phaseId, medium: "Novel" });
    expect((await storyData(t.db, u)).pieces.find((p) => p.id === id)).toMatchObject({ release: "2036-S1", phaseId, medium: "Novel" });
  });
});
