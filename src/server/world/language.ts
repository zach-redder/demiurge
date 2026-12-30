import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { entries, entryTypes, links, relationTypes } from "@/server/db/schema";
import { briefs } from "./entries";
import type { Tx } from "./universe";

/** A language at a glance: how much of it there is, a few of its words, and who speaks it. */
export async function languageOf(db: Tx, id: string) {
  const inside = and(eq(links.targetId, id), eq(links.origin, "part"), isNull(links.deletedAt), isNull(entries.deletedAt));
  const [counts, words, speakers] = await Promise.all([
    db.select({ key: entryTypes.key, n: sql<number>`count(*)::int` }).from(links).innerJoin(entries, eq(entries.id, links.sourceId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(inside, inArray(entryTypes.key, ["word", "phrase"]))).groupBy(entryTypes.key),
    db.select({ id: entries.id, title: entries.title, summary: entries.summary }).from(links).innerJoin(entries, eq(entries.id, links.sourceId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(inside, eq(entryTypes.key, "word"))).orderBy(sql`${entries.updatedAt} desc`, entries.id).limit(4),
    db.selectDistinct({ id: links.sourceId }).from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).innerJoin(entries, eq(entries.id, links.sourceId)).where(and(eq(links.targetId, id), eq(relationTypes.key, "speaks"), isNull(links.deletedAt), isNull(entries.deletedAt))),
  ]);
  const n = (key: string) => counts.find((c) => c.key === key)?.n ?? 0;
  return { words: n("word"), phrases: n("phrase"), some: words, speakers: (await briefs(db, speakers.map((s) => s.id))).sort((a, b) => a.title.localeCompare(b.title)) };
}
export type LanguageView = Awaited<ReturnType<typeof languageOf>>;
