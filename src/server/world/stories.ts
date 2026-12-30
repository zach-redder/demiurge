import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import type { WorldDate } from "@/lib/calendar";
import { isWhen } from "@/lib/release";
import { beatRelation, titleStyles, type BeatKind, type TitleStyle } from "@/lib/story";
import { entries, entryTypes, links, relationTypes, typeFields } from "@/server/db/schema";
import { briefs, createEntry, saveEntry, setLinkField, type Brief } from "./entries";
import { rootsOf } from "./parts";
import { getCalendar, getTypes, NotFound, relationByKey, type Tx } from "./universe";

/** Types with a part in the timelines. */
const STORY = ["piece", "series", "phase", "convergence", "thread", "reveal"];

export type Beat = { id: string; kind: BeatKind; /** The scene or episode it happens in, when it's known that closely */ partId: string | null; partTitle: string | null; pieceId: string; spot: string; note: string; position: number };
type Dated = Brief & { times: typeof entries.$inferSelect["times"] };
export type Piece = Dated & {
  version: number; medium: string; stage: string; release: string | null; headliner: boolean; style: TitleStyle | null; logline: string;
  phaseId: string | null; seriesIds: string[]; cast: string[]; settings: string[]; sequelTo: string[]; words: number;
};
export type Phase = Brief & { opens: string | null; closes: string | null };
export type StoryData = Awaited<ReturnType<typeof storyData>>;

const columns = {
  id: entries.id, title: entries.title, summary: entries.summary, canon: entries.canon, accent: entries.accent, icon: entries.icon, imageId: entries.imageId, typeId: entries.typeId,
  updatedAt: entries.updatedAt, pinnedAt: entries.pinnedAt, times: entries.times,
};

/** Of several drafts of one thing, only the last counts. */
const onlyLatest = sql`(${entryTypes.key} <> 'draft' or not exists (select 1 from ${links} a join ${links} b on b.target_id = a.target_id and b.origin = 'part' and b.deleted_at is null and b.position > a.position join ${entries} e on e.id = b.source_id and e.type_id = ${entries.typeId} and e.deleted_at is null where a.source_id = ${entries.id} and a.origin = 'part' and a.deleted_at is null))`;

/** Everything the timelines draw, read once. Pages in the trash and their links are left out. */
export async function storyData(db: Tx, universeId: string) {
  const [rows, fields, calendar] = await Promise.all([
    db.select({ ...columns, key: entryTypes.key, fields: entries.fields, version: entries.version, words: entries.words })
      .from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), inArray(entryTypes.key, STORY))).orderBy(asc(entries.createdAt)),
    db.select({ id: typeFields.id, key: typeFields.key, type: entryTypes.key, options: typeFields.options }).from(typeFields).innerJoin(entryTypes, eq(entryTypes.id, typeFields.typeId)).where(and(eq(entryTypes.universeId, universeId), sql`${typeFields.key} is not null`)),
    getCalendar(db, universeId),
  ]), rootOf = await rootsOf(db, universeId);
  const partWords = new Map<string, number>();
  for (const p of await db.select({ id: entries.id, words: entries.words }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), eq(entryTypes.layout, "part"), sql`${entries.words} > 0`, onlyLatest))) { const root = rootOf(p.id); partWords.set(root, (partWords.get(root) ?? 0) + p.words); }
  const ids = rows.map((r) => r.id), typeOf = new Map(rows.map((r) => [r.id, r.key]));
  const linked = ids.length ? await db.select({ id: links.id, source: links.sourceId, target: links.targetId, relation: relationTypes.key, origin: links.origin, kind: links.kind, spot: links.spot, note: links.note, position: links.position })
    .from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).where(and(isNull(links.deletedAt), or(inArray(links.sourceId, ids), inArray(links.targetId, ids))))
    // What was chosen as a fact comes before what was linked by hand.
    .orderBy(sql`${links.origin} = 'field' desc`, asc(links.position), asc(links.createdAt)) : [];
  const others = new Map((await briefs(db, linked.flatMap((l) => [l.source, l.target]))).map((b) => [b.id, b]));
  const field = (type: string, key: string) => fields.find((f) => f.type === type && f.key === key);
  const value = (r: (typeof rows)[number], key: string) => { const f = field(r.key, key); return f ? r.fields[f.id] : undefined; };
  const when = (v: unknown) => (isWhen(v) ? v : null), text = (v: unknown) => (typeof v === "string" ? v : "");
  const styleOf = (v: unknown) => (titleStyles as readonly unknown[]).includes(v) ? (v as TitleStyle) : null;
  /** The other ends of an entry's links of one kind, whichever way round they were made. */
  const byEntry = new Map<string, { other: string; relation: string | null; outgoing: boolean }[]>();
  for (const l of linked) if (others.has(l.source) && others.has(l.target)) for (const [me, other, outgoing] of [[l.source, l.target, true], [l.target, l.source, false]] as const) (byEntry.get(me) ?? byEntry.set(me, []).get(me)!).push({ other, relation: l.relation, outgoing });
  const near = (id: string, relation: string, type?: string) => [...new Set((byEntry.get(id) ?? []).filter((l) => l.relation === relation && (!type || typeOf.get(l.other) === type)).map((l) => l.other))];
  const of = (key: string) => rows.filter((r) => r.key === key);
  const brief = (r: (typeof rows)[number]): Dated => ({ id: r.id, title: r.title, summary: r.summary, canon: r.canon, accent: r.accent, icon: r.icon, imageId: r.imageId, typeId: r.typeId, updatedAt: r.updatedAt, pinnedAt: r.pinnedAt, times: r.times });
  const beats = (id: string): Beat[] => linked.filter((l) => l.origin === "beat" && l.source === id && l.kind && others.has(l.target) && typeOf.get(rootOf(l.target)) === "piece").map((l) => ({ id: l.id, kind: l.kind!, pieceId: rootOf(l.target), partId: rootOf(l.target) === l.target ? null : l.target, partTitle: rootOf(l.target) === l.target ? null : others.get(l.target)!.title, spot: l.spot, note: l.note, position: l.position }));

  const pieces: Piece[] = of("piece").map((r) => ({
    ...brief(r), version: r.version, medium: text(value(r, "medium")), stage: text(value(r, "status")), release: when(value(r, "release")), headliner: value(r, "headliner") === true, style: styleOf(value(r, "title_style")), logline: text(value(r, "logline")),
    phaseId: near(r.id, "part_of", "phase")[0] ?? null, seriesIds: near(r.id, "part_of", "series"), cast: near(r.id, "appears_in"), settings: near(r.id, "set_in"),
    sequelTo: (byEntry.get(r.id) ?? []).filter((l) => l.relation === "sequel_to" && l.outgoing).map((l) => l.other), words: partWords.get(r.id) ?? r.words,
  }));
  const used = new Set(pieces.flatMap((p) => [...p.cast, ...p.settings]));
  return {
    calendar, pieces,
    phases: of("phase").map((r): Phase => ({ ...brief(r), opens: when(value(r, "opens")), closes: when(value(r, "closes")) })),
    series: of("series").map((r) => ({ ...brief(r), style: styleOf(value(r, "title_style")) })),
    convergences: of("convergence").map((r) => ({ ...brief(r), pieces: near(r.id, "part_of", "piece") })),
    threads: of("thread").map((r) => ({ ...brief(r), beats: beats(r.id) })),
    reveals: of("reveal").map((r) => ({ ...brief(r), beats: beats(r.id) })),
    /** Characters and places the pieces use */
    people: [...others.values()].filter((o) => used.has(o.id)),
    stages: field("piece", "status")?.options.choices ?? [], mediums: field("piece", "medium")?.options.choices ?? [],
    /** Which fact holds what, for editing from a timeline */
    fieldIds: Object.fromEntries(fields.filter((f) => f.type === "piece").map((f) => [f.key!, f.id])) as Record<string, string>,
  };
}

/** A new piece, placed on the slate as it's made. */
export async function addPiece(db: Tx, universeId: string, input: { title: string; release: string | null; phaseId: string | null; medium: string | null }) {
  return db.transaction(async (tx) => {
    const type = (await getTypes(tx, universeId)).find((t) => t.key === "piece")!, field = (key: string) => type.fields.find((f) => f.key === key)!.id;
    const made = await createEntry(tx, { universeId, typeId: type.id, title: input.title });
    const values = { ...(input.release ? { [field("release")]: input.release } : {}), ...(input.medium ? { [field("medium")]: input.medium } : {}) };
    let version = made.version;
    if (Object.keys(values).length) { const saved = await saveEntry(tx, made.id, version, { fields: values }); if (saved.ok) version = saved.version; }
    if (input.phaseId) await setLinkField(tx, made.id, version, field("phase"), [input.phaseId]);
    return made.id;
  });
}

/** Adds what a thread or reveal does in a piece. The same piece can hold several. */
export async function addBeat(db: Tx, universeId: string, input: { sourceId: string; pieceId: string; kind: BeatKind; spot: string; note: string }) {
  const { sourceId, pieceId, ...rest } = input;
  if ((await briefs(db, [sourceId, pieceId])).length < 2) throw new NotFound();
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${links.position}), -1)::int + 1` }).from(links).where(and(eq(links.sourceId, sourceId), eq(links.origin, "beat")));
  const [row] = await db.insert(links).values({ universeId, sourceId, targetId: pieceId, relationTypeId: (await relationByKey(db, universeId, beatRelation[rest.kind])).id, origin: "beat", position: n, ...rest }).returning({ id: links.id });
  return row.id;
}
const beat = (id: string) => and(eq(links.id, id), eq(links.origin, "beat"));
export async function saveBeat(db: Tx, universeId: string, id: string, input: { pieceId: string; kind: BeatKind; spot: string; note: string }) {
  const { pieceId, ...rest } = input;
  await db.update(links).set({ targetId: pieceId, relationTypeId: (await relationByKey(db, universeId, beatRelation[rest.kind])).id, ...rest }).where(and(beat(id), isNull(links.deletedAt)));
}
export const removeBeat = (db: Tx, id: string) => db.update(links).set({ deletedAt: new Date() }).where(beat(id));
export const restoreBeat = (db: Tx, id: string) => db.update(links).set({ deletedAt: null }).where(beat(id));

export type LaneKind = "region" | "faction" | "character" | "series";
export const laneTypes: Record<LaneKind, string[]> = { region: ["region", "system"], faction: ["faction", "house"], character: ["character"], series: ["series"] };
export type LinkTime = { from: WorldDate | null; to: WorldDate | null };

/** Everything with a date in the world, and the lanes it belongs to. */
export async function chronology(db: Tx, universeId: string, by: LaneKind | null) {
  const has = sql`(${entries.times} ? 'from' or ${entries.times} ? 'to' or jsonb_array_length(coalesce(${entries.times} -> 'states', '[]')) > 0)`;
  const [dated, edges, types] = await Promise.all([
    db.select({ ...columns, key: entryTypes.key }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), has)),
    by ? db.select({ source: links.sourceId, target: links.targetId, relation: relationTypes.key, origin: links.origin }).from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).where(and(eq(links.universeId, universeId), isNull(links.deletedAt))) : [],
    by ? db.select({ id: entries.id, key: entryTypes.key }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt))) : [],
  ]);
  if (!by) return { items: dated.map((d) => ({ ...d, lanes: [] as string[] })), lanes: [] };
  const key = new Map(types.map((t) => [t.id, t.key])), isLane = (id: string) => laneTypes[by].includes(key.get(id) ?? "");
  // Places sit inside places: an event on a moon belongs to the region around it.
  const up = new Map<string, string[]>(), beside = new Map<string, string[]>(), put = (m: Map<string, string[]>, k: string, v: string) => (m.get(k) ?? m.set(k, []).get(k)!).push(v);
  for (const e of edges) {
    if (!key.has(e.source) || !key.has(e.target)) continue;
    if (["located_in", "orbits", "set_in", "homeworld"].includes(e.relation ?? "")) put(up, e.source, e.target);
    else if (e.origin !== "mention" || key.get(e.source) === "event") { put(beside, e.source, e.target); put(beside, e.target, e.source); }
  }
  const lanesOf = (id: string) => {
    const seen = new Set([id]), found = new Set<string>(isLane(id) ? [id] : []);
    if (by === "region") for (let edge = [id]; edge.length;) { edge = edge.flatMap((x) => up.get(x) ?? []).filter((x) => !seen.has(x) && seen.add(x)); edge.filter(isLane).forEach((x) => found.add(x)); }
    else for (const x of beside.get(id) ?? []) if (isLane(x)) found.add(x);
    return [...found];
  };
  const items = dated.map((d) => ({ ...d, lanes: lanesOf(d.id) }));
  return { items, lanes: (await briefs(db, items.flatMap((i) => i.lanes))).sort((a, b) => a.title.localeCompare(b.title)) };
}
export type Chronology = Awaited<ReturnType<typeof chronology>>;
