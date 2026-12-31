import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Rooted } from "@/lib/names";
import { entries, entryTypes, links } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import type { Tx } from "./universe";

/** What new names can learn from: names already given to some types, and a language's own words. */
export async function namesOf(db: Tx, universeId: string, o: { typeIds: string[]; languageId?: string | null }): Promise<{ like: string[]; taken: string[]; words: Rooted[] }> {
  const [rows, words] = await Promise.all([
    db.select({ title: entries.title, aliases: entries.aliases, typeId: entries.typeId }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
      .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entries.title} <> ''`, sql`${entryTypes.layout} not in ('part', 'asset')`, sql`${entryTypes.key} is distinct from 'inbox'`)).orderBy(entries.createdAt, entries.id),
    o.languageId ? db.select({ title: entries.title, meaning: entries.summary }).from(links).innerJoin(entries, eq(entries.id, links.sourceId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
      .where(and(eq(links.targetId, o.languageId), eq(links.origin, "part"), isNull(links.deletedAt), isNull(entries.deletedAt), eq(entryTypes.key, "word"))).orderBy(entries.createdAt, entries.id) : [],
  ]);
  const chosen = new Set(o.typeIds);
  return { like: rows.filter((r) => chosen.has(r.typeId)).flatMap((r) => [r.title, ...r.aliases]), taken: rows.flatMap((r) => [r.title, ...r.aliases]), words };
}

/** Two pages that nothing joins yet. The same pair for the same seed, so it can stay up all day. */
export async function strangers(db: Tx, universeId: string, seed: string): Promise<[Brief, Brief] | null> {
  const rows = await db.select({ id: entries.id, typeId: entries.typeId }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entries.title} <> ''`, sql`${entries.canon} <> 'Retired'`, sql`${entryTypes.layout} not in ('part', 'asset', 'style', 'chart', 'board')`, sql`coalesce(${entryTypes.key}, '') not in ('inbox', 'brainstorm', 'research', 'creator', 'universe', 'phase', 'series', 'piece')`))
    .orderBy(sql`md5(${entries.id}::text || ${seed})`).limit(16);
  const ids = rows.map((r) => r.id), joined = ids.length ? await db.select({ a: links.sourceId, b: links.targetId }).from(links).where(and(isNull(links.deletedAt), inArray(links.sourceId, ids), inArray(links.targetId, ids))) : [], met = new Set(joined.flatMap((l) => [`${l.a}${l.b}`, `${l.b}${l.a}`]));
  const pairs = rows.flatMap((a, i) => rows.slice(i + 1).filter((b) => !met.has(`${a.id}${b.id}`)).map((b) => [a, b] as const)), pair = pairs.find(([a, b]) => a.typeId !== b.typeId) ?? pairs[0]; if (!pair) return null;
  const found = await briefs(db, pair.map((p) => p.id)), [a, b] = pair.map((p) => found.find((f) => f.id === p.id)); return a && b ? [a, b] : null;
}
