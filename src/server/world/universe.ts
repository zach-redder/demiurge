import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db";
import { entries, entryTypes, mapStyles, relationTypes, typeFields, universes } from "@/server/db/schema";
import { emptyCalendar, type Calendar, type FullCalendar } from "@/lib/calendar";
import { docOf, type Doc } from "@/lib/doc";
import { starterWorkspaces } from "@/lib/work";
import { STARTER_VERSION, starterRelations, starterStyles, starterTypes, type StarterType } from "./starter";

export type Tx = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];
export class NotFound extends Error { constructor(what = "That page") { super(`${what} doesn't exist or is in the trash.`); this.name = "NotFound"; } }

/** What the Medium fact offered before workspaces. */
const FIRST_MEDIUMS = ["Novel", "Novella", "Short story", "Film", "Short film", "TV show", "YouTube video", "Comic", "Card game", "Board game", "Video game", "Song", "Score", "Poem", "ARG", "Map", "Art print", "Handbook", "Website"];

const template = (sections?: string[]): Doc | null =>
  sections ? docOf(...sections.flatMap((s) => [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: s }] }, { type: "paragraph" }])) : null;

const typeRow = (universeId: string, t: StarterType, position: number) => ({
  universeId, key: t.key, name: t.name, plural: t.plural ?? `${t.name}s`, group: t.group, section: t.section, icon: t.icon, accent: t.accent,
  face: t.face ?? "display" as const, layout: t.layout ?? "page", template: template(t.sections), mapLook: t.map ?? null, position,
});

/**
 * Gives a universe the starting types, relations and facts it hasn't been offered yet.
 * Only adds: what the owner renamed, changed or removed stays that way.
 */
async function addStarters(tx: Tx, universeId: string, from: number) {
  const fresh = (since = 1) => since > from;
  // Removed ones count as known, so they don't come back.
  const known = async () => ({
    relations: new Map((await tx.select().from(relationTypes).where(eq(relationTypes.universeId, universeId))).flatMap((r) => (r.key ? [[r.key, r.id] as const] : []))),
    types: new Map((await tx.select().from(entryTypes).where(eq(entryTypes.universeId, universeId)).orderBy(sql`${entryTypes.deletedAt} desc nulls last`)).map((t) => [t.key, t.id])),
  });
  const before = await known();
  const relations = starterRelations.map(([key, name, inverse], position) => ({ universeId, key, name, inverse, position })).filter((r) => !before.relations.has(r.key));
  if (relations.length) await tx.insert(relationTypes).values(relations);
  const types = starterTypes.flatMap((t, i) => (fresh(t.since) && !before.types.has(t.key) ? [typeRow(universeId, t, i)] : []));
  if (types.length) await tx.insert(entryTypes).values(types);
  if (fresh(3)) {
    for (const t of starterTypes) if (t.map) await tx.update(entryTypes).set({ mapLook: t.map }).where(and(eq(entryTypes.universeId, universeId), eq(entryTypes.key, t.key), isNull(entryTypes.mapLook)));
    if (!(await tx.select({ id: mapStyles.id }).from(mapStyles).where(eq(mapStyles.universeId, universeId)).limit(1)).length) await tx.insert(mapStyles).values(starterStyles.map(({ name, ...look }, position) => ({ universeId, name, look, position })));
  }

  if (fresh(4)) {
    // The medium says how a piece is written. Choices the owner changed are kept; ones never touched gain the new mediums.
    const id = (await known()).types.get("piece"), [medium] = id ? await tx.select().from(typeFields).where(and(eq(typeFields.typeId, id), eq(typeFields.key, "medium"), isNull(typeFields.deletedAt))) : [];
    if (medium && !medium.options.workspaces) {
      const have = medium.options.choices ?? [], untouched = have.join() === FIRST_MEDIUMS.join();
      await tx.update(typeFields).set({ options: { ...medium.options, choices: untouched ? Object.keys(starterWorkspaces) : have, workspaces: starterWorkspaces } }).where(eq(typeFields.id, medium.id));
    }
  }

  const now = await known(), fields = await tx.select().from(typeFields).where(inArray(typeFields.typeId, [...now.types.values()]));
  const rows = [];
  for (const t of starterTypes) {
    const typeId = now.types.get(t.key), mine = fields.filter((f) => f.typeId === typeId), isNew = !before.types.has(t.key);
    if (!typeId) continue;
    let next = mine.reduce((n, f) => Math.max(n, f.position + 1), 0);
    for (const f of t.fields ?? []) {
      // A fact from an earlier version gets its handle, if the owner still has it under the name it came with.
      const old = f.key && !mine.some((m) => m.key === f.key) ? mine.find((m) => !m.key && !m.deletedAt && m.label === f.label && m.kind === f.kind) : undefined;
      if (old) await tx.update(typeFields).set({ key: f.key }).where(eq(typeFields.id, old.id));
      if (old || !(isNew || fresh(f.since)) || (f.key && mine.some((m) => m.key === f.key))) continue;
      rows.push({
        typeId, key: f.key ?? null, label: f.label, kind: f.kind, secret: f.secret ?? false, position: next++,
        options: { choices: f.choices, typeIds: f.to?.flatMap((k) => now.types.get(k) ?? []), relationTypeId: f.relation && now.relations.get(f.relation), inverse: f.inverse, ...(f.key === "medium" ? { workspaces: starterWorkspaces } : {}) },
      });
    }
  }
  if (rows.length) await tx.insert(typeFields).values(rows);
}

/** The current universe. The first visit creates it, with its starting types and relations. */
export async function getUniverse(db: Database) {
  const find = (tx: Tx) => tx.select().from(universes).where(isNull(universes.deletedAt)).orderBy(asc(universes.createdAt)).limit(1);
  const [found] = await find(db);
  if (found && found.starterVersion >= STARTER_VERSION) return found;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7201)`); // Two first visits at once must not make two universes
    let [now] = await find(tx);
    if (now && now.starterVersion >= STARTER_VERSION) return now;
    const from = now?.starterVersion ?? 0;
    now ??= (await tx.insert(universes).values({ name: "My universe" }).returning())[0];
    await addStarters(tx, now.id, from);
    return (await tx.update(universes).set({ starterVersion: STARTER_VERSION }).where(eq(universes.id, now.id)).returning())[0];
  });
}

/** The calendar, with each era under the name of its page. */
export async function getCalendar(db: Tx, universeId: string): Promise<FullCalendar> {
  const [row] = await db.select({ calendar: universes.calendar }).from(universes).where(eq(universes.id, universeId)), calendar = row?.calendar ?? emptyCalendar;
  // An era in the trash keeps its place, or every date after it would shift.
  const pages = calendar.eras.length ? await db.select({ id: entries.id, title: entries.title, accent: entries.accent }).from(entries).where(inArray(entries.id, calendar.eras.map((e) => e.id))) : [];
  return { ...calendar, eras: calendar.eras.map((e) => { const p = pages.find((x) => x.id === e.id); return { ...e, title: p?.title ?? "A deleted era", accent: p?.accent ?? null }; }) };
}
export const saveCalendar = (db: Tx, universeId: string, calendar: Calendar) => db.update(universes).set({ calendar }).where(eq(universes.id, universeId));

export async function getTypes(db: Tx, universeId: string) {
  const [types, fields] = await Promise.all([
    db.select().from(entryTypes).where(and(eq(entryTypes.universeId, universeId), isNull(entryTypes.deletedAt))).orderBy(asc(entryTypes.position), asc(entryTypes.createdAt)),
    db.select().from(typeFields).where(isNull(typeFields.deletedAt)).orderBy(asc(typeFields.position), asc(typeFields.createdAt)),
  ]);
  return types.map((t) => ({ ...t, fields: fields.filter((f) => f.typeId === t.id) }));
}
export type EntryType = Awaited<ReturnType<typeof getTypes>>[number];
export type TypeField = EntryType["fields"][number];

export const getRelations = (db: Tx, universeId: string) =>
  db.select().from(relationTypes).where(and(eq(relationTypes.universeId, universeId), isNull(relationTypes.deletedAt))).orderBy(asc(relationTypes.position), asc(relationTypes.createdAt));
export type RelationType = Awaited<ReturnType<typeof getRelations>>[number];

export async function relationByKey(db: Tx, universeId: string, key: string) {
  const [row] = await db.select().from(relationTypes).where(and(eq(relationTypes.universeId, universeId), eq(relationTypes.key, key), isNull(relationTypes.deletedAt)));
  if (!row) throw new Error(`The "${key}" relation is missing.`);
  return row;
}
export async function typeByKey(db: Tx, universeId: string, key: string) {
  const [row] = await db.select().from(entryTypes).where(and(eq(entryTypes.universeId, universeId), eq(entryTypes.key, key), isNull(entryTypes.deletedAt)));
  if (!row) throw new Error(`The "${key}" type is missing.`);
  return row;
}
