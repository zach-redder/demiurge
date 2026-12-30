import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Look, LookData } from "@/lib/prompt";
import { assets, entries, entryTypes, links } from "@/server/db/schema";
import type { Tx } from "./universe";
import { getTypes } from "./universe";

const words = ["features", "mood", "lighting", "prompt", "avoid"] as const;
/** The looks of these sheets or guides. A fact marked secret stays out, since a prompt or a brief leaves the site. */
async function looksOf(db: Tx, universeId: string, ids: string[]) {
  if (!ids.length) return new Map<string, Look & { id: string; title: string }>();
  const [rows, types, picks] = await Promise.all([
    db.select({ id: entries.id, title: entries.title, typeId: entries.typeId, fields: entries.fields, work: entries.work }).from(entries).where(and(inArray(entries.id, ids), isNull(entries.deletedAt))), getTypes(db, universeId),
    db.select({ sourceId: links.sourceId, asset: assets.id }).from(links).innerJoin(assets, eq(assets.entryId, links.targetId)).innerJoin(entries, eq(entries.id, links.targetId))
      .where(and(inArray(links.sourceId, ids), eq(links.origin, "pick"), inArray(links.slot, ["approved", "example"]), eq(assets.kind, "image"), isNull(assets.deletedAt), isNull(entries.deletedAt), isNull(links.deletedAt))).orderBy(asc(links.position), asc(links.createdAt)),
  ]);
  return new Map(rows.map((r) => {
    const fields = types.find((t) => t.id === r.typeId)?.fields ?? [], word = (key: string) => { const f = fields.find((x) => x.key === key), v = f && !f.secret ? r.fields[f.id] : ""; return typeof v === "string" ? v : ""; };
    return [r.id, { id: r.id, title: r.title, ...(Object.fromEntries(words.map((k) => [k, word(k)])) as Pick<Look, (typeof words)[number]>), palette: (r.work.palette ?? []).map(({ name, hex }) => ({ name, hex })), pictures: picks.filter((p) => p.sourceId === r.id).map((p) => p.asset) }];
  }));
}
/** The world's style guide: the first one made, if there are several. */
export async function guideOf(db: Tx, universeId: string): Promise<LookData["guide"]> {
  const [guide] = await db.select({ id: entries.id }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), eq(entryTypes.layout, "style"), isNull(entries.deletedAt))).orderBy(asc(entries.createdAt), asc(entries.id)).limit(1);
  return guide ? (await looksOf(db, universeId, [guide.id])).get(guide.id) ?? null : null;
}
/** Reference sheets by the page they describe. */
export async function sheetsOf(db: Tx, universeId: string, ids: string[]): Promise<Map<string, Look & { id: string }>> {
  if (!ids.length) return new Map();
  const found = await db.select({ page: links.targetId, id: entries.id }).from(links).innerJoin(entries, eq(entries.id, links.sourceId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(inArray(links.targetId, ids), eq(links.origin, "part"), eq(entryTypes.key, "reference_sheet"), isNull(links.deletedAt), isNull(entries.deletedAt))).orderBy(asc(links.position), asc(links.createdAt));
  const looks = await looksOf(db, universeId, found.map((f) => f.id)), out = new Map<string, Look & { id: string }>();
  for (const f of found) { const look = looks.get(f.id); if (look && !out.has(f.page)) out.set(f.page, look); }
  return out;
}
export async function lookOf(db: Tx, universeId: string, id: string): Promise<LookData> {
  const [sheets, guide] = await Promise.all([sheetsOf(db, universeId, [id]), guideOf(db, universeId)]);
  return { sheet: sheets.get(id) ?? null, guide };
}
