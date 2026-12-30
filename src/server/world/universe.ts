import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db";
import { entryTypes, relationTypes, typeFields, universes } from "@/server/db/schema";
import { docOf, type Doc } from "@/lib/doc";
import { starterRelations, starterTypes } from "./starter";

export type Tx = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];
export class NotFound extends Error { constructor(what = "That page") { super(`${what} doesn't exist or is in the trash.`); this.name = "NotFound"; } }

const template = (sections?: string[]): Doc | null =>
  sections ? docOf(...sections.flatMap((s) => [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: s }] }, { type: "paragraph" }])) : null;

/** The current universe. The first visit creates it, with its starting types and relations. */
export async function getUniverse(db: Database) {
  const find = (tx: Tx) => tx.select().from(universes).where(isNull(universes.deletedAt)).orderBy(asc(universes.createdAt)).limit(1);
  const [found] = await find(db);
  if (found) return found;
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(7201)`); // Two first visits at once must not make two universes
    const [now] = await find(tx);
    if (now) return now;
    const [universe] = await tx.insert(universes).values({ name: "My universe" }).returning();
    const relations = await tx.insert(relationTypes).values(starterRelations.map(([key, name, inverse], position) => ({ universeId: universe.id, key, name, inverse, position }))).returning();
    const types = await tx.insert(entryTypes).values(starterTypes.map((t, position) => ({
      universeId: universe.id, key: t.key, name: t.name, plural: t.plural ?? `${t.name}s`, group: t.group, section: t.section, icon: t.icon, accent: t.accent,
      face: t.face ?? "display", layout: t.layout ?? "page", template: template(t.sections), position,
    }))).returning();
    const typeId = new Map(types.map((t) => [t.key, t.id])), relationId = new Map(relations.map((r) => [r.key, r.id]));
    await tx.insert(typeFields).values(starterTypes.flatMap((t) => (t.fields ?? []).map((f, position) => ({
      typeId: typeId.get(t.key)!, label: f.label, kind: f.kind, secret: f.secret ?? false, position,
      options: { choices: f.choices, typeIds: f.to?.map((k) => typeId.get(k)!), relationTypeId: f.relation && relationId.get(f.relation), inverse: f.inverse },
    }))));
    return universe;
  });
}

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
