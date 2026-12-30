import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { FlagKind } from "@/lib/world";
import { entries, entryTypes, flags, typeFields } from "@/server/db/schema";
import type { Tx } from "./universe";

export async function addFlag(db: Tx, input: { id?: string; entryId: string; kind: FlagKind; note: string; place: "text" | "field" | "entry"; fieldId?: string; quote?: string }) {
  const [flag] = await db.insert(flags).values(input).onConflictDoUpdate({ target: flags.id, set: { kind: input.kind, note: input.note, deletedAt: null } }).returning();
  return flag;
}
export const resolveFlag = (db: Tx, id: string) => db.update(flags).set({ deletedAt: new Date() }).where(eq(flags.id, id));
export const flagsOf = (db: Tx, entryId: string) => db.select().from(flags).where(and(eq(flags.entryId, entryId), isNull(flags.deletedAt))).orderBy(desc(flags.createdAt));
export type Flag = Awaited<ReturnType<typeof flagsOf>>[number];

export const listFlags = (db: Tx, universeId: string, f: { kind?: string; section?: string } = {}) =>
  db.select({ flag: flags, entry: { id: entries.id, title: entries.title }, section: entryTypes.section, type: entryTypes.name, field: typeFields.label })
    .from(flags).innerJoin(entries, eq(entries.id, flags.entryId)).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).leftJoin(typeFields, eq(typeFields.id, flags.fieldId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), isNull(flags.deletedAt), f.kind ? eq(sql`${flags.kind}`, f.kind) : undefined, f.section ? eq(entryTypes.section, f.section) : undefined))
    .orderBy(desc(flags.createdAt));
