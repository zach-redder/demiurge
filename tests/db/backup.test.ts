import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, getTableName, sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { docOf, paragraph } from "@/lib/doc";
import { appSettings, assets, editorNotes, entries, revisions, users } from "@/server/db/schema";
import { putFile } from "@/server/storage";
import { backupIsLate, backupWarning, lastBackup, listBackups, makeBackup, readBackup, restoreInto } from "@/server/world/backup";
import { createEntry, getEntry, saveEntry, trashEntries } from "@/server/world/entries";
import { exportedTables } from "@/server/world/export";
import { getTypes, getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, into: typeof t, folder: string, page: string;
/** Every row as text. A backup keeps times to the millisecond. */
const all = async (db: typeof t.db) => Object.fromEntries(await Promise.all(Object.values(exportedTables).filter((x) => getTableName(x) !== "app_settings").map(async (x) => [getTableName(x), (await db.execute<{ r: string }>(sql`select (to_jsonb(t) - 'search')::text as r from ${x} t order by 1`)).rows.map((r) => r.r.replace(/(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?)\d*(\+00:00)/g, (_, at: string) => new Date(`${at}Z`).toISOString()))])));
beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "demiurge-backup-")); vi.stubEnv("FILES_DIR", folder); vi.stubEnv("BLOB_READ_WRITE_TOKEN", ""); vi.stubEnv("BLOB_STORE_ID", "");
  t = await freshDatabase(); into = await freshDatabase("restore"); const universeId = (await getUniverse(t.db)).id, types = await getTypes(t.db, universeId), id = (k: string) => types.find((x) => x.key === k)!.id;
  page = (await createEntry(t.db, { universeId, typeId: id("character"), title: "Ünsal “Quote” \n Ōe", body: docOf(paragraph("First.")) })).id; await saveEntry(t.db, page, 1, { body: docOf(paragraph("Second, with an em 🜂.")), authorNotes: "Hidden.", times: {}, aliases: ["a,b", 'c"d', ""] });
  const gone = (await createEntry(t.db, { universeId, typeId: id("term"), title: "In the trash" })).id; await trashEntries(t.db, [gone]); const file = (await createEntry(t.db, { universeId, typeId: id("asset"), title: "Picture" })).id;
  await putFile("assets/picture.png", new Uint8Array(200_000).map((_, i) => i * 7), "image/png"); await t.db.insert(assets).values({ entryId: file, kind: "image", path: "assets/picture.png", filename: "Picture.png", mime: "image/png", size: 200_000 });
  await t.db.insert(editorNotes).values({ universeId, entryId: page, kind: "cut", quote: "x", message: "y", sourceIds: [gone] }); await t.db.insert(users).values({ name: "Owner", email: "owner@example.com", emailVerified: true });
}, 30_000);
afterAll(async () => { await t.pool.end(); await into.pool.end(); vi.unstubAllEnvs(); rmSync(folder, { recursive: true, force: true }); });
beforeEach(() => rmSync(join(folder, "backups"), { recursive: true, force: true }));

it("a backup restored into an empty database is the same world, files and history included", async () => {
  const before = await all(t.db), made = await makeBackup(t.db); expect(made).toMatchObject({ pages: 2, files: 1, missing: 0 }); expect(await lastBackup(t.db)).toEqual(made); expect(backupIsLate(made)).toBe(false);
  const original = readFileSync(join(folder, "assets/picture.png")); rmSync(join(folder, "assets"), { recursive: true });
  await getUniverse(into.db); // A new site has made its starting types already
  expect(await restoreInto(into.db, async () => (await readBackup(made.name))!)).toEqual({ pages: 2, files: 1, missing: 0 });
  expect(await all(into.db)).toEqual(before); expect(readFileSync(join(folder, "assets/picture.png")).equals(original)).toBe(true); expect((await into.db.select().from(revisions).where(eq(revisions.entryId, page))).length).toBeGreaterThan(0);
  expect((await into.db.execute(sql`select 1 from entries where search @@ to_tsquery('english', 'second')`)).rows).toHaveLength(1); // Search is rebuilt
  const now = (await getEntry(into.db, page))!; await saveEntry(into.db, page, now.version, { title: "Still works" }); expect((await getEntry(into.db, page))!.title).toBe("Still works");
  expect(await into.db.select().from(users)).toEqual([]);
  // And never over an existing world
  await expect(restoreInto(into.db, async () => (await readBackup(made.name))!)).rejects.toThrow("already has pages"); expect((await getEntry(into.db, page))!.title).toBe("Still works");
});
it("keeps the newest thirty", async () => {
  for (let i = 1; i <= 31; i++) await putFile(`backups/2020-01-${String(i).padStart(2, "0")}-080000.zip`, new Uint8Array(1), "application/zip"); writeFileSync(join(folder, "backups", "mine.txt"), "not a backup");
  const made = await makeBackup(t.db), kept = (await listBackups()).map((b) => b.name); expect(kept).toHaveLength(30); expect(kept[0]).toBe(made.name); expect(kept.at(-1)).toBe("2020-01-03-080000.zip"); expect(readdirSync(join(folder, "backups"))).toContain("mine.txt");
});
it("a backup that can't be written says so, and old ones stay", async () => {
  await putFile("backups/2020-01-01-080000.zip", new Uint8Array(1), "application/zip"); const broken = new Proxy(t.db, { get: (o, k) => (k === "transaction" ? () => Promise.reject(new Error("No connection.")) : Reflect.get(o, k) as unknown) });
  await expect(makeBackup(broken)).rejects.toThrow("No connection."); expect((await listBackups()).map((b) => b.name)).toEqual(["2020-01-01-080000.zip"]); expect(await lastBackup(t.db)).toMatchObject({ error: "No connection." }); expect(backupIsLate(await lastBackup(t.db))).toBe(true);
  await t.db.delete(appSettings).where(eq(appSettings.key, "backup")); expect([await backupWarning(t.db), await backupWarning(t.db, Date.now() + 4 * 86_400_000)]).toEqual([false, true]); expect(backupIsLate(await lastBackup(t.db))).toBe(true);
});
it("a damaged or partial zip restores nothing", async () => {
  const empty = await freshDatabase("damaged"); try {
    const made = await makeBackup(t.db), whole = readFileSync(join(folder, "backups", made.name)), open = (b: Buffer) => async () => new Blob([new Uint8Array(b)]).stream();
    for (const bad of [whole.subarray(0, whole.length / 2), Buffer.from("not a zip")]) await expect(restoreInto(empty.db, open(bad))).rejects.toThrow();
    expect(await empty.db.select().from(entries)).toEqual([]);
  } finally { await empty.pool.end(); }
});
it("only opens backups", async () => { for (const n of ["../assets/picture.png", "x.zip", "2020-01-01-080000.zip/../../x"]) expect(await readBackup(n)).toBeNull(); });
