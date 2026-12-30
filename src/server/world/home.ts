import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { entries, entryTypes, flags } from "@/server/db/schema";
import { searchEntries } from "./search";
import type { Tx } from "./universe";

export async function homeData(db: Tx, universeId: string) {
  const count = async (key: string) => (await db.select({ n: sql<number>`count(*)::int` }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), eq(entryTypes.key, key))))[0].n;
  const [recent, inbox, [open], [forgotten]] = await Promise.all([
    searchEntries(db, universeId, { limit: 9 }),
    count("inbox"),
    db.select({ n: sql<number>`count(*)::int` }).from(flags).innerJoin(entries, eq(entries.id, flags.entryId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), isNull(flags.deletedAt))),
    // Something worth rediscovering: at random, from what hasn't been touched for the longest
    db.select({ id: entries.id }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
      .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entryTypes.key} not in ('asset', 'inbox') and ${entryTypes.layout} <> 'part'`, sql`${entries.updatedAt} < now() - interval '14 days'`)).orderBy(sql`random()`).limit(1),
  ]);
  return { recent: recent.items, total: recent.total, inbox, flags: open.n, rediscover: forgotten?.id ?? null };
}

/** Everything waiting to be sorted, newest first. */
export const inboxNotes = (db: Tx, universeId: string) =>
  db.select({ id: entries.id, title: entries.title, text: entries.bodyText, body: entries.body, createdAt: entries.createdAt }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), eq(entryTypes.key, "inbox"))).orderBy(desc(entries.createdAt)).limit(200);
