import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entryTypes, relationTypes } from "@/server/db/schema";
import { addLink, createEntry, trashEntries } from "@/server/world/entries";
import { changeMap } from "@/server/world/map";
import { placeView } from "@/server/world/places";
import { getUniverse } from "@/server/world/universe";
import { freshDatabase } from "../helpers/database";

let t: Awaited<ReturnType<typeof freshDatabase>>, u: string; const at: Record<string, string> = {};
const make = async (key: string, title: string) => { const [type] = await t.db.select({ id: entryTypes.id }).from(entryTypes).where(eq(entryTypes.key, key)); return (at[title] = (await createEntry(t.db, { universeId: u, typeId: type.id, title })).id); };
const tie = async (a: string, relation: string, b: string) => { const [r] = await t.db.select({ id: relationTypes.id }).from(relationTypes).where(eq(relationTypes.key, relation)); await addLink(t.db, { universeId: u, sourceId: at[a], targetId: at[b], relationTypeId: r.id }); };
const see = async (title: string) => (await placeView(t.db, u, at[title]))!;
const names = (v: Awaited<ReturnType<typeof see>>, key: string) => (v.groups.find((g) => g.key === key)?.items ?? []).map((i) => i.entry.title + (i.through ? ` (${i.through.title})` : ""));

beforeAll(async () => {
  t = await freshDatabase(); u = (await getUniverse(t.db)).id;
  for (const [k, n] of [["world", "Aldermere"], ["world", "Bray"], ["moon", "Wick"], ["station", "Tollhouse"], ["character", "Nessa"], ["character", "Piet"], ["event", "The Long Tide"], ["piece", "Low Water"], ["faction", "The Ropewalk"], ["item", "Tide Clock"], ["line", "The Slow Boat"], ["gate", "Ferry Arch"], ["chart", "Coast of Aldermere"], ["chart", "Streets of Tollhouse"], ["path", "The Herring Run"]]) await make(k, n);
  for (const [a, r, b] of [["Wick", "orbits", "Aldermere"], ["Tollhouse", "located_in", "Wick"], ["Nessa", "homeworld", "Aldermere"], ["Piet", "homeworld", "Tollhouse"], ["The Long Tide", "located_in", "Aldermere"], ["Low Water", "set_in", "Wick"], ["The Ropewalk", "located_in", "Tollhouse"], ["Tide Clock", "made_by", "The Ropewalk"], ["The Slow Boat", "calls_at", "Tollhouse"], ["Ferry Arch", "located_in", "Aldermere"], ["Coast of Aldermere", "map_of", "Aldermere"], ["Streets of Tollhouse", "map_of", "Tollhouse"]]) await tie(a, r, b);
  const [a, b] = [crypto.randomUUID(), crypto.randomUUID()];
  for (const [id, n] of [[a, "Aldermere"], [b, "Bray"]]) await changeMap(t.db, u, { op: "object.add", id, entryId: at[n], shape: "body", at: [0, 0, 0] });
  await changeMap(t.db, u, { op: "object.add", id: crypto.randomUUID(), entryId: at["The Herring Run"], shape: "path", points: [{ id: "1", at: [0, 0, 0], on: a }, { id: "2", at: [1, 0, 0], on: b }] });
});
afterAll(() => t.pool.end());

describe("what a place gathers", () => {
  it("lists what is on it, on its moons and in its cities, and says where", async () => {
    const v = await see("Aldermere");
    expect(names(v, "character")).toEqual(["Nessa", "Piet (Tollhouse)"]); expect(names(v, "moon")).toEqual(["Wick"]); expect(names(v, "station")).toEqual(["Tollhouse (Wick)"]);
    expect(names(v, "event")).toEqual(["The Long Tide"]); expect(names(v, "piece")).toEqual(["Low Water (Wick)"]); expect(names(v, "faction")).toEqual(["The Ropewalk (Tollhouse)"]); expect(names(v, "gate")).toEqual(["Ferry Arch"]); expect(names(v, "line")).toEqual(["The Slow Boat (Tollhouse)"]);
  });
  it("counts what was made by those who are there", async () => expect(names(await see("Aldermere"), "item")).toEqual(["Tide Clock (The Ropewalk)"]));
  it("keeps to what's inside, not what's around", async () => { const v = await see("Tollhouse"); expect(names(v, "character")).toEqual(["Piet"]); expect(names(v, "event")).toEqual([]); });
  it("lists its maps apart, nearest first", async () => { const v = await see("Aldermere"); expect(v.maps.map((m) => m.entry.title)).toEqual(["Coast of Aldermere", "Streets of Tollhouse"]); expect(names(v, "chart")).toEqual([]); });
  it("finds the lanes that pass through it on the map, and where they go", async () => { expect((await see("Aldermere")).lanes).toMatchObject([{ entry: { title: "The Herring Run" }, to: [{ title: "Bray" }] }]); expect((await see("Wick")).lanes).toEqual([]); });
  it("doesn't go round in circles, or show what's in the trash", async () => {
    await tie("Aldermere", "located_in", "Tollhouse"); await trashEntries(t.db, [at.Nessa]); const v = await see("Aldermere");
    expect(names(v, "world")).toEqual([]); expect(names(v, "character")).toEqual(["Piet (Tollhouse)"]);
  });
});
