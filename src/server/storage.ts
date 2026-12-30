import "server-only";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { del, get, list, put } from "@vercel/blob";

/** Paths come from our own table, but are still checked: letters, digits, dashes and dots only. */
const SAFE = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*(?:\.[a-z0-9]+)?$/;
const check = (path: string) => { if (!SAFE.test(path)) throw new Error("Unexpected file path."); return path; };

export const usesBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const root = () => resolve(process.env.FILES_DIR ?? ".local/files");
const local = (path: string) => { const full = resolve(join(root(), check(path))); if (!full.startsWith(root() + sep)) throw new Error("Unexpected file path."); return full; };

export async function putFile(path: string, data: Uint8Array, mime: string) {
  if (usesBlob()) await put(check(path), Buffer.from(data), { access: "private", contentType: mime, addRandomSuffix: false });
  else { await mkdir(dirname(local(path)), { recursive: true }); await writeFile(local(path), data); }
}

/** For files too large to hold in memory. */
export async function putFileStream(path: string, data: ReadableStream<Uint8Array>, mime: string) {
  if (usesBlob()) await put(check(path), data, { access: "private", contentType: mime, addRandomSuffix: false, multipart: true });
  else { await mkdir(dirname(local(path)), { recursive: true }); await pipeline(Readable.fromWeb(data as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(local(path))); }
}

/** Every file in one folder. */
export async function listFiles(folder: string): Promise<{ path: string; size: number; at: Date }[]> {
  if (usesBlob()) {
    const out: { path: string; size: number; at: Date }[] = []; let cursor: string | undefined;
    do { const page = await list({ prefix: folder, cursor }); out.push(...page.blobs.map((b) => ({ path: b.pathname, size: b.size, at: b.uploadedAt }))); cursor = page.hasMore ? page.cursor : undefined; } while (cursor);
    return out;
  }
  const dir = local(folder.replace(/\/$/, "")), names = await readdir(dir).catch(() => []);
  return Promise.all(names.map(async (n) => { const s = await stat(join(dir, n)); return { path: folder + n, size: s.size, at: s.mtime }; }));
}

/** The file's contents, or null when it's missing. A range is only honored for local files; Blob handles its own. */
export async function readFileStream(path: string, range?: { start: number; end: number }): Promise<ReadableStream<Uint8Array> | null> {
  if (usesBlob()) return (await get(check(path), { access: "private", headers: range ? { range: `bytes=${range.start}-${range.end}` } : undefined }))?.stream ?? null;
  if (!(await stat(local(path)).catch(() => null))) return null;
  return Readable.toWeb(createReadStream(local(path), range)) as ReadableStream<Uint8Array>;
}

export async function deleteFile(path: string) {
  if (usesBlob()) await del(check(path));
  else await rm(local(path), { force: true });
}
