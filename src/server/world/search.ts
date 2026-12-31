import { and, asc, desc, eq, exists, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { ViewFilters } from "@/lib/world";
import { entries, entryTags, entryTypes, links, savedViews, tags } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import type { Tx } from "./universe";

/** What a person types, as a search that also matches the word they're halfway through. */
export function toQuery(input: string) {
  const words = input.normalize("NFKC").match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.map((w, i) => (i === words.length - 1 ? `${w}:*` : w)).join(" & ");
}
const escapeLike = (s: string) => s.replace(/[\\%_]/g, "\\$&");

export type Hit = Brief & { excerpt: string | null; aliases: string[] };
export const PAGE = 60;

export async function searchEntries(db: Tx, universeId: string, f: ViewFilters & { limit?: number; offset?: number; fuzzy?: boolean }): Promise<{ items: Hit[]; total: number }> {
  const q = f.q?.trim() ?? "", query = toQuery(q), limit = Math.min(f.limit ?? PAGE, 200), offset = f.offset ?? 0;
  const ts = sql`to_tsquery('english', ${query})`, name = sql`lower(${entries.title})`, like = escapeLike(q.toLowerCase());
  const conditions: (SQL | undefined)[] = [eq(entries.universeId, universeId), isNull(entries.deletedAt), isNull(entryTypes.deletedAt)];
  // Files and inbox notes have their own pages; they appear here only when asked for.
  if (!f.type?.length) conditions.push(sql`${entryTypes.key} not in ('asset', 'inbox')`);
  // Scenes, cards and other parts are found by name or words, but don't crowd the lists.
  if (!f.type?.length && !q && !f.linksTo) conditions.push(sql`${entryTypes.layout} <> 'part'`);
  if (f.type?.length) conditions.push(inArray(entries.typeId, f.type));
  if (f.section) conditions.push(eq(entryTypes.section, f.section));
  if (f.canon?.length) conditions.push(inArray(entries.canon, f.canon));
  if (f.tag?.length) {
    for (const t of f.tag) conditions.push(exists(db.select({ x: sql`1` }).from(entryTags).innerJoin(tags, eq(tags.id, entryTags.tagId)).where(and(eq(entryTags.entryId, entries.id), eq(sql`lower(${tags.name})`, t.toLowerCase()), isNull(tags.deletedAt)))));
  }
  if (f.linksTo) conditions.push(exists(db.select({ x: sql`1` }).from(links).where(and(isNull(links.deletedAt), or(and(eq(links.sourceId, entries.id), eq(links.targetId, f.linksTo)), and(eq(links.targetId, entries.id), eq(links.sourceId, f.linksTo)))))));
  if (q) {
    conditions.push(or(
      query ? sql`${entries.search} @@ ${ts}` : undefined,
      sql`${name} like ${`%${like}%`}`,
      sql`lower(join_text(${entries.aliases})) like ${`%${like}%`}`,
      f.fuzzy === false || q.length < 3 ? undefined : sql`word_similarity(${q.toLowerCase()}, ${name}) > 0.45`,
    ));
  }
  // Exact name, then names that start with it, then names that contain it, then text, then near misses.
  const rank = sql`case when ${name} = ${q.toLowerCase()} then 0 when ${name} like ${`${like}%`} then 1 when ${name} like ${`%${like}%`} then 2 when lower(join_text(${entries.aliases})) like ${`%${like}%`} then 3 ${query ? sql`when ${entries.search} @@ ${ts} then 4` : sql``} else 5 end`;
  const order = f.sort === "title" ? [asc(name)] : q && f.sort !== "recent" ? [rank, ...(query ? [desc(sql`ts_rank(${entries.search}, ${ts})`)] : []), desc(entries.updatedAt)] : [desc(entries.updatedAt)];
  const rows = await db.select({
    id: entries.id, title: entries.title, summary: entries.summary, canon: entries.canon, accent: entries.accent, icon: entries.icon, imageId: entries.imageId, cover: entries.cover,
    typeId: entries.typeId, updatedAt: entries.updatedAt, pinnedAt: entries.pinnedAt, aliases: entries.aliases,
    excerpt: query ? sql<string | null>`case when to_tsvector('english', ${entries.bodyText}) @@ ${ts} then ts_headline('english', ${entries.bodyText}, ${ts}, 'StartSel=⟦, StopSel=⟧, MaxWords=24, MinWords=12, MaxFragments=1') end` : sql<null>`null`,
    total: sql<number>`count(*) over ()::int`,
  }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(...conditions)).orderBy(...order, asc(entries.id)).limit(limit).offset(offset);
  return { items: rows.map((r) => ({ ...r, total: undefined })), total: rows[0]?.total ?? 0 };
}

export const listTags = (db: Tx, universeId: string) =>
  db.select({ name: tags.name, count: sql<number>`count(${entries.id})::int` }).from(tags)
    .leftJoin(entryTags, eq(entryTags.tagId, tags.id)).leftJoin(entries, and(eq(entries.id, entryTags.entryId), isNull(entries.deletedAt)))
    .where(and(eq(tags.universeId, universeId), isNull(tags.deletedAt))).groupBy(tags.id, tags.name).having(sql`count(${entries.id}) > 0`).orderBy(asc(sql`lower(${tags.name})`));

export const listViews = (db: Tx, universeId: string) => db.select().from(savedViews).where(and(eq(savedViews.universeId, universeId), isNull(savedViews.deletedAt))).orderBy(asc(sql`lower(${savedViews.name})`));
export type SavedView = Awaited<ReturnType<typeof listViews>>[number];

export async function pinned(db: Tx, universeId: string) {
  const [pages, views] = await Promise.all([
    db.select({ id: entries.id, title: entries.title, icon: sql<string>`coalesce(${entries.icon}, ${entryTypes.icon})` }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
      .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entries.pinnedAt} is not null`)).orderBy(sql`${entryTypes.key} = 'universe' desc`, asc(entries.pinnedAt)),
    db.select({ id: savedViews.id, name: savedViews.name, filters: savedViews.filters }).from(savedViews).where(and(eq(savedViews.universeId, universeId), isNull(savedViews.deletedAt), sql`${savedViews.pinnedAt} is not null`)).orderBy(asc(savedViews.pinnedAt)),
  ]);
  return { pages, views };
}
export type Pinned = Awaited<ReturnType<typeof pinned>>;

export type GraphData = { nodes: { id: string; title: string; typeId: string; accent: string | null; canon: string; degree: number }[]; edges: { source: string; target: string; relationId: string }[] };
/** The web of entries. With a center, only what's within `depth` steps of it. */
export async function graph(db: Tx, universeId: string, center?: string, depth = 1): Promise<GraphData> {
  let ids: string[] | null = null;
  if (center) {
    const reached = new Set([center]);
    let edge = [center];
    for (let i = 0; i < depth && edge.length; i++) {
      const rows = await db.select({ s: links.sourceId, t: links.targetId }).from(links).where(and(isNull(links.deletedAt), or(inArray(links.sourceId, edge), inArray(links.targetId, edge))));
      edge = [...new Set(rows.flatMap((r) => [r.s, r.t]))].filter((id) => !reached.has(id));
      edge.forEach((id) => reached.add(id));
    }
    ids = [...reached];
  }
  const nodes = await db.select({ id: entries.id, title: entries.title, typeId: entries.typeId, accent: entries.accent, canon: entries.canon }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), ids ? inArray(entries.id, ids) : sql`${entryTypes.key} not in ('asset', 'inbox') and ${entryTypes.layout} not in ('part', 'board')`));
  const there = new Set(nodes.map((n) => n.id));
  const rows = await db.select({ source: links.sourceId, target: links.targetId, relationId: links.relationTypeId }).from(links).where(and(eq(links.universeId, universeId), isNull(links.deletedAt), ids ? inArray(links.sourceId, ids) : undefined));
  const edges = [...new Map(rows.filter((r) => there.has(r.source) && there.has(r.target)).map((r) => [`${r.source}${r.target}${r.relationId}`, r])).values()];
  const degree = new Map<string, number>();
  for (const e of edges) for (const id of [e.source, e.target]) degree.set(id, (degree.get(id) ?? 0) + 1);
  return { nodes: nodes.map((n) => ({ ...n, degree: degree.get(n.id) ?? 0 })), edges };
}
export { briefs };
