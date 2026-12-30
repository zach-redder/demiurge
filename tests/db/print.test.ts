import { strFromU8, unzipSync } from "fflate";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insertSampleWorld } from "../../scripts/sample";
import { toPaper, toText, type Material } from "@/lib/material";
import { entries } from "@/server/db/schema";
import { gather, type Ask } from "@/server/print/gather";
import { pdfPress, toPdf } from "@/server/print/pdf";
import { toWord } from "@/server/print/word";
import { getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string;
beforeAll(async () => { t = await freshDatabase(); await insertSampleWorld(t.db); u = (await getUniverse(t.db)).id; });
afterAll(() => t.pool.end());
const idOf = async (title: string) => (await t.db.select({ id: entries.id }).from(entries).where(eq(entries.title, title)))[0].id;
const get = async (title: string, ask: Partial<Ask> = {}) => gather(t.db, u, await idOf(title), { what: "work", part: null, secrets: false, ...ask });
const wordText = (file: Buffer) => strFromU8(unzipSync(new Uint8Array(file))["word/document.xml"]);
const pdf = (m: Material) => { const press = pdfPress(); return toPdf(toPaper(m, { size: "letter", pics: new Map(), measure: press.measure }), new Map(), press); };

describe("taking a piece out of the site", () => {
  it("gathers a manuscript in reading order, chapters first to last", async () => {
    const m = await get("The Warden of Cinderwick"), text = toText(m);
    expect(m).toMatchObject({ kind: "manuscript", chapters: [{ title: "Ash in the Coat" }, { title: "What the Marsh Owes" }, { title: null }] });
    const at = ["Ash in the Coat", "counted the kilns by their breath", "his boots were clean", "What the Marsh Owes", "salted the step"].map((x) => text.indexOf(x));
    expect(at.every((n, i) => n >= 0 && (!i || n > at[i - 1])), String(at)).toBe(true);
    expect(text, "working titles of scenes are for the writer").not.toContain("Counting the kilns");
  });
  it("takes the latest draft of a script, or the one asked for", async () => {
    expect(await get("Raft Season")).toMatchObject({ kind: "script", mode: "screenplay", scripts: [{ title: "First draft" }] });
    const dusk = await get("The Long Shift", { part: await idOf("Dusk") }); expect(dusk).toMatchObject({ note: "Dusk", scripts: [{ title: "Dusk" }] });
  });
  it("leaves secret facts out unless they're asked for", async () => {
    expect(toText(await get("Eleven Cold Bells"))).toContain("Back page, bottom right"); expect(toText(await get("Eleven Cold Bells"))).not.toContain("spell PEAT");
    expect(toText(await get("Eleven Cold Bells", { secrets: true }))).toContain("spell PEAT");
  });
  it("never lets author notes out", async () => {
    const id = await idOf("Harrowmere"); await t.db.update(entries).set({ authorNotes: "Nobody may read this" }).where(eq(entries.id, id));
    for (const secrets of [false, true]) expect(toText(await get("Harrowmere", { what: "page", secrets }))).not.toContain("Nobody may read this");
  });
  it("builds a handbook from its pages as they are now", async () => {
    const id = await idOf("Banking"); await t.db.update(entries).set({ summary: "Changed this minute." }).where(eq(entries.id, id));
    const m = await get("Keeping a Fire"); expect(m).toMatchObject({ kind: "handbook", byline: "Set down by the wardens of Cinderwick" }); expect(toText(m)).toContain("Changed this minute.");
  });
  it("lists a game's pieces with their facts", async () => { const text = toText(await get("Sand Table")); for (const x of ["Sand cubes", "**Quantity:** 80", "Hold more sand than anyone"]) expect(text).toContain(x); });
  it.each(["The Warden of Cinderwick", "Raft Season", "What the Heron Saw", "Marshlight Radio One", "Peat", "Bellwater", "The Long Shift", "Keeping a Fire", "Sand Table", "Wick and Weather", "Underfoot", "Marsh Atlas"])("makes a PDF and a Word file of %s", async (title) => {
    const m = await get(title), a = await pdf(m), b = await toWord(toPaper(m, { size: "a4", pics: new Map() }), new Map());
    expect(a.subarray(0, 5).toString()).toBe("%PDF-"); expect(a.length).toBeGreaterThan(5000); expect(wordText(b).length).toBeGreaterThan(1000);
  });
  it("puts every word of the manuscript in the Word file", async () => {
    const m = await get("The Warden of Cinderwick"), xml = wordText(await toWord(toPaper(m, { size: "letter", pics: new Map() }), new Map())), text = xml.replace(/<[^>]+>/g, "");
    for (const x of ["counted the kilns by their breath", "his boots were clean", "salted the step that morning"]) expect(text).toContain(x);
  });
});
