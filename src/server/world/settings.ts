import { and, eq, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import type { Doc } from "@/lib/doc";
import { entries, entryTypes, links, relationTypes, typeFields } from "@/server/db/schema";
import type { Database } from "@/server/db";
import type { field, relation, type } from "./schemas";
import { getTypes, NotFound, relationByKey, type Tx } from "./universe";

/** Types the tool itself relies on. They can be renamed and restyled, but not removed. */
export const FIXED_TYPES = ["inbox", "asset", "creator", "brainstorm", "piece", "series", "phase", "convergence", "thread", "reveal", "event", "era"];
export const FIXED_RELATIONS = ["mentions", "related", "part_of", "appears_in", "set_in", "sequel_to", "located_in", "orbits", "unfolds_in", "hinted_in", "revealed_in", "worked_on"];

const max = (rows: { position: number }[]) => rows.reduce((n, r) => Math.max(n, r.position + 1), 0);

export async function addType(db: Database, universeId: string, input: z.infer<typeof type>) {
  const [row] = await db.insert(entryTypes).values({ ...input, universeId, key: `own_${crypto.randomUUID().slice(0, 8)}`, position: max(await getTypes(db, universeId)) }).returning();
  return row.id;
}
export const saveType = (db: Tx, id: string, input: Partial<z.infer<typeof type>> & { template?: Doc | null }) => db.update(entryTypes).set(input).where(eq(entryTypes.id, id));

/** Removes a type nothing uses. Pages keep their type, so one in use has to be emptied first. */
export async function removeType(db: Database, id: string): Promise<{ ok: true } | { ok: false; inUse: number }> {
  return db.transaction(async (tx) => {
    const [t] = await tx.select().from(entryTypes).where(and(eq(entryTypes.id, id), isNull(entryTypes.deletedAt))).for("update");
    if (!t || FIXED_TYPES.includes(t.key)) throw new NotFound("That type");
    const [{ n }] = await tx.select({ n: sql<number>`count(*)::int` }).from(entries).where(eq(entries.typeId, id)); // The trash counts: those pages can come back
    if (n) return { ok: false, inUse: n };
    await tx.update(entryTypes).set({ deletedAt: new Date() }).where(eq(entryTypes.id, id));
    return { ok: true };
  });
}

export async function addField(db: Database, universeId: string, typeId: string, input: z.infer<typeof field>) {
  const t = (await getTypes(db, universeId)).find((x) => x.id === typeId);
  if (!t) throw new NotFound("That type");
  const [row] = await db.insert(typeFields).values({ ...input, typeId, position: max(t.fields) }).returning();
  return row.id;
}
/** A field's kind is fixed once made, because its saved values depend on it. Changing its relation carries over to links already made. */
export async function saveField(db: Database, universeId: string, id: string, input: Omit<z.infer<typeof field>, "kind">) {
  await db.transaction(async (tx) => {
    const [was] = await tx.select().from(typeFields).where(and(eq(typeFields.id, id), isNull(typeFields.deletedAt))).for("update");
    if (!was) throw new NotFound("That field");
    const [f] = await tx.update(typeFields).set(input).where(eq(typeFields.id, id)).returning();
    // A choice given another name in the same place was renamed, so pages that chose it follow.
    const old = was.options.choices ?? [], now = input.options.choices ?? [], renamed = old.length === now.length ? old.flatMap((c, i) => (c !== now[i] && !now.includes(c) && !old.includes(now[i]) ? [[c, now[i]]] : [])) : [];
    if (f.kind === "choice") for (const [from, to] of renamed) await tx.update(entries).set({ fields: sql`jsonb_set(${entries.fields}, ${sql`array[${id}]::text[]`}, to_jsonb(${to}::text))` }).where(sql`${entries.fields} ->> ${id} = ${from}`);
    if (f.kind === "link" || f.kind === "links") await tx.update(links).set({ relationTypeId: f.options.relationTypeId ?? (await relationByKey(tx, universeId, "related")).id }).where(eq(links.fieldId, id));
  });
}
/** Hides a field. What pages hold in it stays, links included, and comes back if the field is restored. */
export const removeField = (db: Tx, id: string) => db.update(typeFields).set({ deletedAt: new Date() }).where(and(eq(typeFields.id, id), isNull(typeFields.key)));
export const restoreField = (db: Tx, id: string) => db.update(typeFields).set({ deletedAt: null }).where(eq(typeFields.id, id));
export async function orderFields(db: Database, ids: string[]) {
  await db.transaction(async (tx) => { for (const [position, id] of ids.entries()) await tx.update(typeFields).set({ position }).where(eq(typeFields.id, id)); });
}

export async function addRelation(db: Tx, universeId: string, input: z.infer<typeof relation>) {
  const [{ n }] = await db.select({ n: sql<number>`coalesce(max(${relationTypes.position}), 0)::int + 1` }).from(relationTypes).where(eq(relationTypes.universeId, universeId));
  const [row] = await db.insert(relationTypes).values({ ...input, universeId, position: n }).returning();
  return row.id;
}
export const saveRelation = (db: Tx, id: string, input: z.infer<typeof relation>) => db.update(relationTypes).set(input).where(eq(relationTypes.id, id));
export async function removeRelation(db: Database, id: string): Promise<{ ok: true } | { ok: false; inUse: number }> {
  return db.transaction(async (tx) => {
    const [r] = await tx.select().from(relationTypes).where(and(eq(relationTypes.id, id), isNull(relationTypes.deletedAt))).for("update");
    if (!r || FIXED_RELATIONS.includes(r.key ?? "")) throw new NotFound("That relation");
    const [{ n }] = await tx.select({ n: sql<number>`(select count(*) from ${links} where ${links.relationTypeId} = ${id} and ${links.deletedAt} is null)::int + (select count(*) from ${typeFields} where ${typeFields.options}->>'relationTypeId' = ${id} and ${typeFields.deletedAt} is null)::int` }).from(relationTypes).where(eq(relationTypes.id, id));
    if (n) return { ok: false, inUse: n };
    await tx.update(relationTypes).set({ deletedAt: new Date() }).where(eq(relationTypes.id, id));
    return { ok: true };
  });
}
