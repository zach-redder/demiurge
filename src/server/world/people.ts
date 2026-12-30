import { and, asc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { kinOf, type Bond } from "@/lib/family";
import type { Tie } from "@/lib/people";
import type { Times } from "@/lib/calendar";
import { entries, entryTypes, links, relationTypes, typeFields } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import type { Tx } from "./universe";

export type PersonBrief = Brief & { times: Times };
const blood = "parent_of", marriage = "married_to";

/** The people around someone, or in a family: their ties to each other, their family tree, and who led when. */
export async function peopleView(db: Tx, universeId: string, id: string, key: string) {
  if (key !== "character" && key !== "house") return null;
  const a = alias(entries, "a"), b = alias(entries, "b"), ta = alias(entryTypes, "ta"), tb = alias(entryTypes, "tb");
  const rows = await db.select({ id: links.id, source: links.sourceId, target: links.targetId, origin: links.origin, key: relationTypes.key, name: relationTypes.name, inverse: relationTypes.inverse, note: links.note, starts: links.starts, ends: links.ends, back: sql<boolean | null>`(${typeFields.options}->>'inverse')::boolean` })
    .from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).leftJoin(typeFields, eq(typeFields.id, links.fieldId)).innerJoin(a, eq(a.id, links.sourceId)).innerJoin(b, eq(b.id, links.targetId)).innerJoin(ta, eq(ta.id, a.typeId)).innerJoin(tb, eq(tb.id, b.typeId))
    .where(and(eq(links.universeId, universeId), isNull(links.deletedAt), isNull(a.deletedAt), isNull(b.deletedAt), or(isNull(relationTypes.key), ne(relationTypes.key, "mentions")),
      or(and(eq(ta.section, "characters"), eq(tb.section, "characters")), inArray(sql`${id}::uuid`, [links.sourceId, links.targetId])))).orderBy(asc(relationTypes.position), asc(links.position), asc(links.createdAt));
  const ties = rows.map(({ source, target, back, origin: _, ...r }): Tie => ({ ...r, a: back ? target : source, b: back ? source : target }));
  const known = new Map((await briefs(db, ties.flatMap((t) => [t.a, t.b]))).map((e) => [e.id, e])), kinds = new Map((await db.select({ id: entryTypes.id, section: entryTypes.section }).from(entryTypes).where(eq(entryTypes.universeId, universeId))).map((t) => [t.id, t.section])), isPerson = (x: string) => kinds.get(known.get(x)?.typeId ?? "") === "characters";

  const led = ties.filter((t) => t.key === "leads" && t.b === id && isPerson(t.a)), heirs = ties.filter((t) => t.key === "heir_to" && t.b === id && isPerson(t.a));
  const between = ties.filter((t) => isPerson(t.a) && isPerson(t.b)), family = between.filter((t) => t.key === blood || t.key === marriage), bonds: Bond[] = family.map((t) => ({ kind: t.key === blood ? "parent" : "partner", a: t.a, b: t.b }));
  const members = ties.filter((t) => t.key === "member_of" && t.b === id && isPerson(t.a)).map((t) => t.a), starts = key === "house" ? [...new Set([...led.map((t) => t.a), ...members, ...heirs.map((t) => t.a)])] : [id];
  const kin = bonds.length ? kinOf(starts, bonds) : new Set<string>(), tree = [...kin].filter((x) => bonds.some((y) => y.a === x || y.b === x) || key === "house");
  const direct = key === "character" ? between.filter((t) => t.a === id || t.b === id) : [], near = new Set(direct.flatMap((t) => [t.a, t.b]));
  const around = between.filter((t) => near.has(t.a) && near.has(t.b));

  const wanted = [...new Set([...tree, ...near, ...led.map((t) => t.a), ...heirs.map((t) => t.a)])], times = new Map(wanted.length ? (await db.select({ id: entries.id, times: entries.times }).from(entries).where(inArray(entries.id, wanted))).map((e) => [e.id, e.times]) : []);
  const inTree = new Set(tree);
  return { kind: key as "character" | "house", people: wanted.flatMap((x): PersonBrief[] => { const e = known.get(x); return e ? [{ ...e, times: times.get(x) ?? {} }] : []; }), tree, family: family.filter((t) => inTree.has(t.a) && inTree.has(t.b)), led, heirs, ties: around };
}
export type PeopleView = NonNullable<Awaited<ReturnType<typeof peopleView>>>;
