import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { entries, entryTypes, flags } from "@/server/db/schema";
import { lastLines } from "@/lib/stopped";
import type { Cover } from "@/lib/tint";
import { around } from "./parts";
import { searchEntries } from "./search";
import type { Tx } from "./universe";

export type Resume = { title: string; /** The piece it's a part of */ root: string | null; at: Date; href: string; before: string; after: string; cover: Cover | null };
/** The text written in last, and its last lines. Until something is written, the page changed last that has words. */
async function resume(db: Tx, universeId: string): Promise<Resume | null> {
  const [e] = await db.select({ id: entries.id, title: entries.title, text: entries.bodyText, stoppedAt: entries.stoppedAt, writtenAt: entries.writtenAt, updatedAt: entries.updatedAt, cover: entries.cover, layout: entryTypes.layout }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entries.words} > 0`, sql`${entryTypes.layout} not in ('asset', 'board') and ${entryTypes.key} is distinct from 'inbox'`)).orderBy(sql`${entries.writtenAt} desc nulls last`, desc(entries.updatedAt)).limit(1);
  if (!e) return null;
  const { before, after, at } = lastLines(e.text, e.stoppedAt), rootId = e.layout === "part" ? (await around(db, e.id)).at(-1) : undefined, [root] = rootId ? await db.select({ title: entries.title, cover: entries.cover }).from(entries).where(and(eq(entries.id, rootId), isNull(entries.deletedAt))) : [];
  return { title: e.title, root: root ? root.title || "Untitled" : null, at: e.writtenAt ?? e.updatedAt, href: `/e/${root ? `${rootId}/work?part=${e.id}` : e.id}#at-${e.id}-${e.text.slice(0, at).replaceAll("\n", "").length}`, before, after, cover: e.cover ?? root?.cover ?? null };
}

export async function homeData(db: Tx, universeId: string, /** Never in front of an audience */ mine = true) {
  const count = async (key: string) => (await db.select({ n: sql<number>`count(*)::int` }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), eq(entryTypes.key, key))))[0].n;
  const [recent, inbox, [open], [forgotten], last] = await Promise.all([
    searchEntries(db, universeId, { limit: 9 }),
    count("inbox"),
    db.select({ n: sql<number>`count(*)::int` }).from(flags).innerJoin(entries, eq(entries.id, flags.entryId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), isNull(flags.deletedAt))),
    // Something worth rediscovering: at random, from what hasn't been touched for the longest
    db.select({ id: entries.id }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
      .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entryTypes.key} not in ('asset', 'inbox') and ${entryTypes.layout} <> 'part'`, sql`${entries.updatedAt} < now() - interval '14 days'`)).orderBy(sql`random()`).limit(1),
    mine ? resume(db, universeId) : null,
  ]);
  return { resume: last, recent: recent.items, total: recent.total, inbox, flags: open.n, rediscover: forgotten?.id ?? null };
}

/** Everything waiting to be sorted, newest first. */
export const inboxNotes = (db: Tx, universeId: string) =>
  db.select({ id: entries.id, title: entries.title, text: entries.bodyText, body: entries.body, createdAt: entries.createdAt }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), eq(entryTypes.key, "inbox"))).orderBy(desc(entries.createdAt)).limit(200);
