import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { insertSampleWorld } from "../../scripts/sample";
import { briefMarkdown } from "@/lib/brief";
import { entries, typeFields } from "@/server/db/schema";
import { getEntry, saveEntry, trashEntries } from "@/server/world/entries";
import { briefOf } from "@/server/world/insights";
import { lookOf } from "@/server/world/look";
import { getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string;
beforeAll(async () => { t = await freshDatabase(); u = (await getUniverse(t.db)).id; await insertSampleWorld(t.db); });
afterAll(() => t.pool.end());
const idOf = async (title: string) => (await t.db.select({ id: entries.id }).from(entries).where(eq(entries.title, title)))[0].id;

describe("how things should look", () => {
  it("finds a page's own sheet and the world's style guide", async () => {
    const { sheet, guide } = await lookOf(t.db, u, await idOf("Ilse Varnholt"));
    expect(sheet).toMatchObject({ avoid: "Armor, a crown", palette: [{ name: "Coat", hex: "#4a5160" }, { name: "Kiln light", hex: "#d98a45" }] });
    expect(guide).toMatchObject({ title: "How this world looks", mood: "Quiet, patient, a little cold" });
  });
  it("gives a page without a sheet only the style guide", async () => { const look = await lookOf(t.db, u, await idOf("Corin Vale")); expect(look.sheet).toBeNull(); expect(look.guide).not.toBeNull(); });
  it("puts both into a commission brief", async () => {
    const text = briefMarkdown(await briefOf(t.db, u, await idOf("The Warden of Cinderwick")));
    for (const x of ["How it should look", "Lens flare, chrome, crowds", "Burn scar across the left hand", "Coat #4a5160"]) expect(text).toContain(x);
  });
  it("leaves out a fact the owner has marked secret, everywhere it would leave the site", async () => {
    await t.db.update(typeFields).set({ secret: true }).where(eq(typeFields.key, "features"));
    expect((await lookOf(t.db, u, await idOf("Ilse Varnholt"))).sheet?.features).toBe("");
    expect(briefMarkdown(await briefOf(t.db, u, await idOf("The Warden of Cinderwick")))).not.toContain("Burn scar");
    await t.db.update(typeFields).set({ secret: false }).where(eq(typeFields.key, "features"));
  });
  it("follows an edit, and forgets a guide in the trash", async () => {
    const ilse = await idOf("Ilse Varnholt"), id = (await lookOf(t.db, u, ilse)).sheet!.id, e = (await getEntry(t.db, id))!;
    await saveEntry(t.db, id, e.version, { work: { palette: [] } }); expect((await lookOf(t.db, u, ilse)).sheet?.palette).toEqual([]);
    await trashEntries(t.db, [await idOf("How this world looks")]); expect((await lookOf(t.db, u, ilse)).guide).toBeNull();
  });
});
