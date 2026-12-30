import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";
import { del, get, put } from "@vercel/blob";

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
