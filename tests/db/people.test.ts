import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entryTypes, relationTypes, typeFields } from "@/server/db/schema";
import { addLink, createEntry, describeLink, linksOf, setLinkField, trashEntries } from "@/server/world/entries";
import { peopleView } from "@/server/world/people";
import { getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string; const at: Record<string, string> = {};
const make = async (key: string, title: string) => { const [type] = await t.db.select({ id: entryTypes.id }).from(entryTypes).where(eq(entryTypes.key, key)); return (at[title] = (await createEntry(t.db, { universeId: u, typeId: type.id, title })).id); };
const tie = async (a: string, relation: string, b: string) => { const [r] = await t.db.select({ id: relationTypes.id }).from(relationTypes).where(eq(relationTypes.key, relation)); await addLink(t.db, { universeId: u, sourceId: at[a], targetId: at[b], relationTypeId: r.id }); };
const see = async (title: string, key = "character") => (await peopleView(t.db, u, at[title], key))!, name = (id: string) => Object.keys(at).find((n) => at[n] === id)!, names = (ids: string[]) => ids.map(name).sort();

beforeAll(async () => {
  t = await freshDatabase(); u = (await getUniverse(t.db)).id;
  for (const n of ["Ada", "Bram", "Cleo", "Dov", "Esk", "Fia", "Stranger"]) await make("character", n);
  await make("house", "House Tarn"); await make("faction", "The Oars");
  for (const [a, r, b] of [["Ada", "married_to", "Bram"], ["Ada", "parent_of", "Cleo"], ["Bram", "parent_of", "Cleo"], ["Cleo", "parent_of", "Dov"], ["Dov", "ally_of", "Esk"], ["Esk", "enemy_of", "Cleo"], ["Cleo", "member_of", "House Tarn"], ["Dov", "heir_to", "House Tarn"], ["Esk", "member_of", "The Oars"], ["Fia", "member_of", "House Tarn"]]) await tie(a, r, b);
  const [head] = await t.db.select({ id: typeFields.id }).from(typeFields).innerJoin(entryTypes, eq(entryTypes.id, typeFields.typeId)).where(eq(typeFields.label, "Head")); await setLinkField(t.db, at["House Tarn"], 1, head.id, [at.Ada]);
});
afterAll(() => t.pool.end());

describe("families and relationships", () => {
  it("finds a whole family from anyone in it, and only by blood or marriage", async () => { for (const n of ["Dov", "Ada"]) expect(names((await see(n)).tree)).toEqual(["Ada", "Bram", "Cleo", "Dov"]); expect((await see("Esk")).tree).toEqual([]); });
  it("gathers the people around someone, and the ties between those people", async () => { const v = await see("Dov"); expect(v.ties.map((x) => `${name(x.a)} ${x.name} ${name(x.b)}`).sort()).toEqual(["Cleo parent of Dov", "Dov ally of Esk", "Esk enemy of Cleo"]); });
  it("starts a house's tree from its members, heirs and heads, even one without family", async () => { const v = await see("House Tarn", "house"); expect(names(v.tree)).toEqual(["Ada", "Bram", "Cleo", "Dov", "Fia"]); expect(v.led.map((x) => [name(x.a), name(x.b)])).toEqual([["Ada", "House Tarn"]]); expect(v.heirs.map((x) => name(x.a))).toEqual(["Dov"]); });
  it("carries the dates of a tie", async () => { const l = (await linksOf(t.db, at.Ada)).find((x) => x.relation === "married to")!; await describeLink(t.db, l.id, { note: "Twice", starts: { era: "x", year: 3 }, ends: null }); expect((await see("Ada")).family.find((f) => f.key === "married_to")).toMatchObject({ note: "Twice", starts: { year: 3 } }); });
  it("leaves out people in the trash, and pages that aren't about people", async () => { await trashEntries(t.db, [at.Bram]); expect(names((await see("Dov")).tree)).toEqual(["Ada", "Cleo", "Dov"]); expect(await peopleView(t.db, u, at["The Oars"], "faction")).toBeNull(); expect((await see("Stranger")).people).toEqual([]); });
});
