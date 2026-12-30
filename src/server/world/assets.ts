import { and, desc, eq, ilike, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { imageSize } from "image-size";
import { z } from "zod";
import type { CreditKind } from "@/lib/world";
import type { Database } from "@/server/db";
import { assets, assetUses, entries } from "@/server/db/schema";
import { putFile } from "@/server/storage";
import { briefs, createEntry } from "./entries";
import { typeByKey, type Tx } from "./universe";

export const MAX_FILE = 100 * 1024 * 1024;
/** The kinds we accept, recognized by their first bytes, never by name or by what the browser claims. */
const signatures: [mime: string, ext: string, kind: "image" | "audio", test: (b: Buffer) => boolean][] = [
  ["image/png", "png", "image", (b) => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))],
  ["image/jpeg", "jpg", "image", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/gif", "gif", "image", (b) => /^GIF8[79]a/.test(b.toString("latin1", 0, 6))],
  ["image/webp", "webp", "image", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP"],
  ["image/avif", "avif", "image", (b) => /^ftypavi[fs]/.test(b.toString("latin1", 4, 12))],
  ["audio/wav", "wav", "audio", (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WAVE"],
  ["audio/ogg", "ogg", "audio", (b) => b.toString("latin1", 0, 4) === "OggS"],
  ["audio/flac", "flac", "audio", (b) => b.toString("latin1", 0, 4) === "fLaC"],
  ["audio/mp4", "m4a", "audio", (b) => /^ftypM4[AB]/.test(b.toString("latin1", 4, 11))],
  ["audio/mpeg", "mp3", "audio", (b) => b.toString("latin1", 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe6) === 0xe2)],
];
export function recognize(data: Uint8Array) {
  const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), hit = signatures.find(([, , , test]) => test(b));
  return hit ? { mime: hit[0], ext: hit[1], kind: hit[2] } : null;
}
export class BadFile extends Error {}

export async function createAsset(db: Database | Tx, universeId: string, file: { name: string; data: Uint8Array }, more: { importBatchId?: string; onStored?: (path: string) => void } = {}) {
  if (file.data.byteLength > MAX_FILE) throw new BadFile("That file is over 100 MB.");
  const type = recognize(file.data);
  if (!type) throw new BadFile("Use a PNG, JPEG, GIF, WebP or AVIF image, or an MP3, WAV, OGG, FLAC or M4A sound.");
  let size: { width?: number; height?: number } = {};
  if (type.kind === "image") try { size = imageSize(file.data); } catch { throw new BadFile("That image seems to be damaged."); }
  const path = `assets/${crypto.randomUUID()}.${type.ext}`;
  await putFile(path, file.data, type.mime);
  more.onStored?.(path);
  return db.transaction(async (tx) => {
    const entry = await createEntry(tx, { universeId, typeId: (await typeByKey(tx, universeId, "asset")).id, title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), importBatchId: more.importBatchId });
    const [asset] = await tx.insert(assets).values({ entryId: entry.id, kind: type.kind, path, filename: file.name, mime: type.mime, size: file.data.byteLength, width: size.width, height: size.height }).returning();
    return asset;
  });
}

const VIDEO: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^https:\/\/(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)([\w-]{6,20})/, (m) => `https://www.youtube-nocookie.com/embed/${m[1]}`],
  [/^https:\/\/youtu\.be\/([\w-]{6,20})/, (m) => `https://www.youtube-nocookie.com/embed/${m[1]}`],
  [/^https:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/([\w-]{5,20})/, (m) => `https://www.instagram.com/${m[1]}/${m[2]}/embed`],
  [/^https:\/\/(?:www\.)?tiktok\.com\/@[\w.-]+\/video\/(\d{8,25})/, (m) => `https://www.tiktok.com/embed/v2/${m[1]}`],
];
/** The player address for a video link, or null when it isn't a site we embed. */
export function videoEmbed(url: string) {
  for (const [test, build] of VIDEO) { const m = test.exec(url.trim()); if (m) return build(m); }
  return null;
}
export async function createVideo(db: Database | Tx, universeId: string, url: string, title?: string, importBatchId?: string) {
  if (!videoEmbed(url)) throw new BadFile("Paste a link to a YouTube, Instagram or TikTok video.");
  return db.transaction(async (tx) => {
    const [known] = await tx.select().from(assets).innerJoin(entries, and(eq(entries.id, assets.entryId), isNull(entries.deletedAt))).where(eq(assets.url, url.trim()));
    if (known) return known.assets;
    const entry = await createEntry(tx, { universeId, typeId: (await typeByKey(tx, universeId, "asset")).id, importBatchId, title: title || new URL(url).hostname.replace(/^www\./, "") + " video" });
    const [asset] = await tx.insert(assets).values({ entryId: entry.id, kind: "video", url: url.trim() }).returning();
    return asset;
  });
}

const fromTable = { asset: assets, title: entries.title, version: entries.version, summary: entries.summary, createdAt: entries.createdAt };
export async function listAssets(db: Tx, universeId: string, f: { q?: string; kind?: string; credit?: string; limit?: number } = {}) {
  return db.select({ ...fromTable, uses: sql<number>`(select count(*)::int from ${assetUses} where ${assetUses.assetId} = ${assets.id})` }).from(assets).innerJoin(entries, eq(entries.id, assets.entryId))
    .where(and(
      eq(entries.universeId, universeId), isNull(entries.deletedAt),
      f.kind ? eq(sql`${assets.kind}`, f.kind) : undefined, f.credit ? eq(sql`${assets.credit}`, f.credit) : undefined,
      f.q ? or(...[entries.title, entries.summary, assets.tool, assets.filename].map((c) => ilike(c, `%${f.q!.replace(/[\\%_]/g, "\\$&")}%`))) : undefined,
    )).orderBy(desc(entries.createdAt)).limit(f.limit ?? 200);
}
export type LibraryItem = Awaited<ReturnType<typeof listAssets>>[number];

export async function assetsById(db: Tx, ids: string[]) {
  if (!ids.length) return [];
  return db.select(fromTable).from(assets).innerJoin(entries, eq(entries.id, assets.entryId)).where(and(inArray(assets.id, ids), isNull(entries.deletedAt)));
}
export async function assetOfEntry(db: Tx, entryId: string) {
  const [asset] = await db.select().from(assets).where(eq(assets.entryId, entryId));
  if (!asset) return null;
  const uses = await db.select({ entryId: assetUses.entryId, place: assetUses.place }).from(assetUses).where(eq(assetUses.assetId, asset.id));
  const [creator] = asset.creatorId ? await briefs(db, [asset.creatorId]) : [];
  return { ...asset, creator: creator ?? null, usedIn: await briefs(db, uses.map((u) => u.entryId)) };
}
export type AssetDetails = NonNullable<Awaited<ReturnType<typeof assetOfEntry>>>;

export type CreditPatch = Partial<{ credit: CreditKind; creatorId: string | null; tool: string; prompt: string; license: string; madeOn: string }>;
export const saveCredits = (db: Tx, id: string, patch: CreditPatch) => db.update(assets).set(patch).where(eq(assets.id, id));

export async function assetFile(db: Tx, id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db.select({ id: assets.id, path: assets.path, mime: assets.mime, size: assets.size }).from(assets).where(and(eq(assets.id, id), isNull(assets.deletedAt), isNotNull(assets.path)));
  return row?.path ? { ...row, path: row.path } : null;
}
