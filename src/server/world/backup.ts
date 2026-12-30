import { createHash } from "node:crypto";
import { count, getTableColumns, getTableName, isNull, min, sql } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { strFromU8, Unzip, UnzipInflate } from "fflate";
import type { Database } from "@/server/db";
import { appSettings, entries } from "@/server/db/schema";
import { deleteFile, listFiles, putFile, putFileStream, readFileStream } from "@/server/storage";
import { exportedTables, exportFiles, FILE_LIST, zipStream } from "./export";

const LATE = 3 * 86_400_000, KEEP = 30, KEY = "backup", FOLDER = "backups/", NAME = /^\d{4}-\d\d-\d\d-\d{6}\.zip$/;
export type Backup = { name: string; size: number; at: string };
export type LastBackup = { at: string; name: string; pages: number; files: number; missing: number } | { at: string; error: string };

const remember = (db: Database, value: LastBackup) => db.insert(appSettings).values({ key: KEY, value }).onConflictDoUpdate({ target: appSettings.key, targetWhere: sql`${appSettings.deletedAt} is null`, set: { value } });
export async function lastBackup(db: Database): Promise<LastBackup | null> { const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(sql`${appSettings.key} = ${KEY} and ${isNull(appSettings.deletedAt)}`); return (row?.value as LastBackup | undefined) ?? null; }

/** Reads a zip from start to end, handing over each file as it's finished. */
export async function readZip(stream: ReadableStream<Uint8Array>, wants: (name: string) => boolean, got: (name: string, data: Uint8Array) => Promise<void> | void) {
  const names: string[] = [], done: { name: string; data: Uint8Array }[] = []; let trouble: Error | null = null, open = 0;
  const zip = new Unzip((file) => {
    names.push(file.name); open++; const parts: Uint8Array[] = [], keep = wants(file.name);
    file.ondata = (error, chunk, final) => { if (error) { trouble = error; return; } if (keep) parts.push(chunk); if (final) { open--; if (keep) done.push({ name: file.name, data: Buffer.concat(parts) }); } };
    file.start();
  });
  zip.register(UnzipInflate);
  const drain = async () => { if (trouble) throw trouble; for (const f of done.splice(0)) await got(f.name, f.data); };
  for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) { zip.push(new Uint8Array(chunk)); await drain(); }
  zip.push(new Uint8Array(0), true); await drain();
  if (open || !names.length) throw new Error("This file is cut short or isn’t a zip.");
  return names;
}
const rowsOf = (data: Uint8Array) => JSON.parse(strFromU8(data)) as Record<string, unknown>[];

export async function listBackups(): Promise<Backup[]> {
  return (await listFiles(FOLDER)).flatMap((f) => { const name = f.path.slice(FOLDER.length); return NAME.test(name) ? [{ name, size: f.size, at: f.at.toISOString() }] : []; }).sort((a, b) => b.name.localeCompare(a.name));
}
export const readBackup = async (name: string) => (NAME.test(name) ? readFileStream(FOLDER + name) : null);

/** Writes everything to one zip, reads it back to be sure it's whole, and only then lets go of the oldest. */
export async function makeBackup(db: Database, now = new Date()): Promise<Extract<LastBackup, { name: string }>> {
  const name = `${now.toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "")}.zip`, path = FOLDER + name;
  try {
    const files = await exportFiles(db), wrote = createHash("sha256"), read = createHash("sha256");
    const watched = (h: typeof wrote) => new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { h.update(chunk); c.enqueue(chunk); } });
    await putFileStream(path, zipStream(files).pipeThrough(watched(wrote)), "application/zip");
    const back = await readFileStream(path); if (!back) throw new Error("The backup wasn’t found after writing it.");
    let pages = 0; const names = new Set(await readZip(back.pipeThrough(watched(read)), (n) => n === "data/entries.json", (_, data) => { pages = rowsOf(data).filter((e) => !e.deletedAt).length; }));
    if (wrote.digest("hex") !== read.digest("hex")) throw new Error("The backup didn’t read back the way it was written.");
    const lost = files.filter((f) => !names.has(f.name)); if (lost.some((f) => "text" in f)) throw new Error("The backup is missing part of your world.");
    const result = { at: now.toISOString(), name, pages, files: files.filter((f) => "stored" in f).length - lost.length, missing: lost.length };
    await remember(db, result);
    for (const old of (await listBackups()).slice(KEEP)) await deleteFile(FOLDER + old.name);
    return result;
  } catch (error) {
    await deleteFile(path).catch(() => {});
    await remember(db, { at: now.toISOString(), error: error instanceof Error ? error.message.slice(0, 300) : "It failed." }).catch(() => {});
    throw error;
  }
}

/** Puts a backup or an export into a database that has no pages yet. All of it, or nothing. */
export async function restoreInto(db: Database, open: () => Promise<ReadableStream<Uint8Array>>) {
  const [{ n }] = await db.select({ n: count() }).from(entries); if (n) throw new Error("This database already has pages. A backup is only restored into an empty one, so nothing can be overwritten.");
  const data = new Map<string, Record<string, unknown>[]>(); await readZip(await open(), (name) => name.startsWith("data/"), (name, d) => void data.set(name, rowsOf(d)));
  for (const t of Object.values(exportedTables)) if (!data.has(`data/${getTableName(t)}.json`)) throw new Error(`This zip isn’t a whole backup: ${getTableName(t)} is missing.`);
  const paths = new Map((data.get(FILE_LIST) as { name: string; path: string; mime: string }[] | undefined ?? []).map((f) => [f.name, f])); let files = 0;
  // Files first: if one can't be written, the world isn't left pointing at nothing.
  await readZip(await open(), (name) => paths.has(name), async (name, d) => { const f = paths.get(name)!; await putFile(f.path, d, f.mime); files++; });
  await db.transaction(async (tx) => {
    for (const t of Object.values(exportedTables) as PgTable[]) {
      // An empty world still has its starting types and calendar; the backup brings its own.
      await tx.delete(t); const columns = Object.entries(getTableColumns(t)).filter(([, c]) => !c.generated), rows = data.get(`data/${getTableName(t)}.json`)!;
      const ready = rows.map((r) => Object.fromEntries(columns.flatMap(([k, c]) => (k in r ? [[k, c.dataType === "date" && typeof r[k] === "string" ? new Date(r[k]) : r[k]]] : []))));
      for (let i = 0; i < ready.length; i += 200) await tx.insert(t).values(ready.slice(i, i + 200) as never);
      const [{ n: now }] = await tx.select({ n: count() }).from(t); if (now !== rows.length) throw new Error(`${getTableName(t)} didn’t come back whole.`);
    }
  });
  return { pages: data.get("data/entries.json")!.filter((e) => !e.deletedAt).length, files, missing: paths.size - files };
}
/** A few days without a good backup is worth saying. */
export const backupIsLate = (last: LastBackup | null, now = Date.now()) => !last || "error" in last || now - Date.parse(last.at) > LATE;
/** Whether Home should say so. A site a day old hasn't missed anything yet. */
export async function backupWarning(db: Database, now = Date.now()) {
  const last = await lastBackup(db); if (last) return backupIsLate(last, now);
  const [{ first }] = await db.select({ first: min(entries.createdAt) }).from(entries).where(isNull(entries.deletedAt)); return Boolean(first && now - first.getTime() > LATE);
}
