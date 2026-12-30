import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { entries, links } from "@/server/db/schema";
import type { Tx } from "./universe";

const rows = async <T>(db: Tx, query: ReturnType<typeof sql>) => (await db.execute(query)).rows as T[];
const listOf = (ids: string[]) => sql`array[${sql.join(ids.map((i) => sql`${i}`), sql`, `)}]::uuid[]`;
const LIVE_PART = sql`l.origin = 'part' and l.deleted_at is null`;

/** These pages and everything inside them, however deep. */
export const within = async (db: Tx, ids: string[]) => ids.length ? (await rows<{ id: string }>(db, sql`
  with recursive t(id) as (select unnest(${listOf(ids)}) union select l.source_id from ${links} l join t on l.target_id = t.id where ${LIVE_PART}) select id from t`)).map((r) => r.id) : [];
/** What a page is in, nearest first. */
export const around = async (db: Tx, id: string) => (await rows<{ id: string }>(db, sql`
  with recursive t(id, depth) as (select l.target_id, 1 from ${links} l where l.source_id = ${id} and ${LIVE_PART} union select l.target_id, t.depth + 1 from ${links} l join t on l.source_id = t.id where ${LIVE_PART} and t.depth < 60) select id from t order by depth`)).map((r) => r.id);

/** The piece or page each part finally belongs to. */
export const rootsOf = async (db: Tx, universeId: string) => {
  const up = new Map((await db.select({ from: links.sourceId, to: links.targetId }).from(links).where(and(eq(links.universeId, universeId), eq(links.origin, "part"), isNull(links.deletedAt)))).map((l) => [l.from, l.to]));
  return (id: string) => { const seen = new Set<string>(); let at = id; while (up.has(at) && !seen.has(at)) { seen.add(at); at = up.get(at)!; } return at; };
};

/** Trash takes the parts along, all with one time, so restoring knows which went together. */
export async function trashEntries(db: Tx, ids: string[]) {
  await db.update(entries).set({ deletedAt: new Date(), pinnedAt: null }).where(and(inArray(entries.id, await within(db, ids)), isNull(entries.deletedAt)));
}
/** Brings back a page, the parts that went with it, and whatever it sits in. */
export async function restoreFromTrash(db: Tx, id: string) {
  const [entry] = await db.select({ at: sql<string>`${entries.deletedAt}::text` }).from(entries).where(eq(entries.id, id));
  if (!entry?.at) return;
  await db.update(entries).set({ deletedAt: null }).where(and(inArray(entries.id, await within(db, [id])), sql`${entries.deletedAt} = ${entry.at}::timestamptz`));
  const outside = await around(db, id);
  if (outside.length) await db.update(entries).set({ deletedAt: null }).where(inArray(entries.id, outside));
}
