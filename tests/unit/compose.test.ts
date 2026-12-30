import { describe, expect, it } from "vitest";
import type { FullCalendar, Times } from "@/lib/calendar";
import { compose, type Kinds } from "@/lib/compose";
import { movedBy, openView, plainPath, type MapObject, type Vec } from "@/lib/map";
import { distance } from "@/lib/space";
import type { MapData } from "@/server/world/map";

const c: FullCalendar = { eras: [{ id: "a", years: 100, title: "A", accent: null }], parts: [{ name: "All", days: 100 }], partName: "Season", dayName: "Day", yearName: "Year" };
const kinds: Kinds = new Map(["world", "ship", "journey", "line", "path", "region", "event", "character"].map((key) => [key, { key, mapLook: key === "ship" ? { kind: "ship" as const, size: 0.5 } : null, accent: "pale" }]));
const entry = (id: string, typeId: string, times: Times = {}) => ({ id, title: id.toUpperCase(), typeId, summary: "", accent: null, icon: null, imageId: null, canon: "Draft", times, flagged: false });
const object = (id: string, entryId: string, at: Vec, more: Partial<MapObject> = {}): MapObject => ({ id, entryId, shape: "body", at, parentId: null, orbit: null, look: {}, points: [], region: null, styleId: null, layers: [], viewId: null, states: {}, ...more });
const y = (year: number) => ({ era: "a", year });
const base: MapData = {
  objects: [object("oa", "a", [0, 0, 0]), object("ob", "b", [10, 0, 0]), object("oc", "c", [20, 0, 0])], ghosts: [], entries: [entry("a", "world"), entry("b", "world"), entry("c", "world"), entry("boat", "ship")],
  members: {}, settings: { guides: [], stops: [] }, styles: [], layers: [], views: [], ships: [{ id: "boat", role: "Ferry", ownerIds: [], homeId: "a" }], journeys: [], lines: [], events: [], owners: [], people: [],
};
const at = (d: MapData, when: number | null, view = openView) => compose(d, kinds, c, view, null, when);
const near = (a: Vec, b: Vec, by: number) => expect(distance(a, b)).toBeLessThan(by);

describe("ships", () => {
  const trip: MapData = { ...base, entries: [...base.entries, entry("j", "journey")], journeys: [{ id: "j", who: ["boat"], calls: [{ id: "1", placeId: "a", arrives: y(10), leaves: y(11) }, { id: "2", placeId: "c", arrives: y(21), leaves: null }] }] };
  it("wait near their home port until a journey begins", () => { const m = at(trip, 2).movers; expect(m).toHaveLength(1); near(m[0].where(0)!.at, [0, 0, 0], 2); expect(at(trip, 2).paths).toHaveLength(0); });
  it("are part of the way between dated stops, with the way behind them drawn", () => { const m = at(trip, 15); near(m.movers[0].where(0)!.at, [10, 1.2, 0], 0.5); expect(m.paths[0].shown).toBeCloseTo(0.5, 1); });
  it("stay at the last stop afterwards", () => near(at(trip, 60).movers[0].where(0)!.at, [20, 0, 0], 0.01));
  it("follow a drawn path when one joins the stops", () => {
    const road = object("road", "p", [0, 0, 0], { shape: "path", points: [{ id: "1", at: [0, 0, 0], on: "oa" }, { id: "2", at: [10, 0, 30] }, { id: "3", at: [20, 0, 0], on: "oc" }] });
    expect(at({ ...trip, objects: [...trip.objects, road], entries: [...trip.entries, entry("p", "path")] }, 15).movers[0].where(0)!.at[2]).toBeGreaterThan(20);
  });
  it("run a line's timetable, and stop when the line does", () => {
    const line: MapData = { ...base, entries: [...base.entries, entry("l", "line", { from: y(5), to: y(9) })], lines: [{ id: "l", stops: ["a", "b"], legs: [10], every: null, loop: false, ships: [{ id: "boat", starts: null, ends: null }] }] };
    near(at(line, 5.05).movers[0].where(0)!.at, [5, 0.6, 0], 0.2);
    near(at(line, 5.05).movers[0].where(12.5)!.at, [10, 0, 0], 0.2);
    near(at(line, 20).movers[0].where(0)!.at, [0, 0, 0], 2);
  });
  it("can be filtered", () => { expect(at(base, null, { ...openView, ships: { show: "none" } }).movers).toHaveLength(0); expect(at(base, null, { ...openView, ships: { show: "role", role: "Ferry" } }).movers).toHaveLength(1); });
});

it("draws a journey's own path between its dates", () => {
  const d: MapData = { ...base, entries: [...base.entries, entry("j", "journey", { from: y(11), to: y(20) })], people: [{ id: "who", title: "Who", typeId: "character", accent: null, icon: null }], journeys: [{ id: "j", who: ["who"], calls: [] }], objects: [...base.objects, object("walk", "j", [0, 0, 0], { shape: "path", points: [{ id: "1", at: [0, 0, 0] }, { id: "2", at: [5, 0, 5] }, { id: "3", at: [10, 0, 0] }] })] };
  const m = at(d, 15); expect(m.paths[0].shown).toBeCloseTo(0.5); expect(m.movers.find((x) => x.entryId === "who")!.where(0)!.at[2]).toBeGreaterThan(3);
  expect(at(d, 5).paths).toHaveLength(0); expect(at(d, null).paths[0].shown).toBe(1);
});

it("takes out what isn't there yet, and says what a view calls it", () => {
  const d: MapData = { ...base, entries: [entry("a", "world", { from: y(50) }), ...base.entries.slice(1)] };
  expect(at(d, 10).bodies.map((b) => b.id)).toEqual(["ob", "oc"]); expect(at(d, 60).bodies).toHaveLength(3);
  expect(at(d, null, { ...openView, labels: { ob: "The Other" } }).bodies.find((b) => b.id === "ob")!.label).toBe("The Other");
});

it("shapes a region from its members, and pulses events where they happen", () => {
  const d: MapData = { ...base, entries: [...base.entries, entry("r", "region"), entry("ev", "event", { from: y(30) })], members: { r: [{ id: "a", direct: true }, { id: "c", direct: false }] }, events: [{ id: "ev", places: ["b"] }], objects: [...base.objects, object("or", "r", [0, 0, 0], { shape: "region", region: { draw: "cloud", from: "members", reach: 3, blobs: [] } })] };
  const m = at(d, 29.5); near(m.regions[0].center, [10, 0, 0], 0.1); expect(m.pulses).toEqual([{ id: "ev", label: "EV", on: "ob" }]); expect(at(d, 40).pulses).toEqual([]);
});

it("works a path out again when one of its ends is moving", () => {
  const d: MapData = { ...base, styles: [{ id: "s", name: "S", ...plainPath }], objects: [...base.objects, object("om", "b", [0, 0, 0], { parentId: "oa", orbit: { radius: 5, tilt: 0, speed: 1, phase: 0 } }), object("op", "c", [0, 0, 0], { shape: "path", styleId: "s", points: [{ id: "1", at: [0, 0, 0], on: "om" }, { id: "2", at: [0, 0, 20] }] })] };
  const m = at(d, null); near(m.paths[0].line[0], [5, 0, 0], 0.01); m.place.place(30, m.place.moves); near(m.paths[0].again!()[0], [-5, 0, 0], 0.01);
});

it("leaves retired pages out until asked, and can show only canon", () => {
  const d: MapData = { ...base, entries: base.entries.map((e) => ({ ...e, canon: e.id === "a" ? "Canon" : e.id === "b" ? "Retired" : "Draft" })) }, shown = (canon?: "current" | "canon" | "all") => at(d, null, { ...openView, canon }).bodies.map((b) => b.entryId);
  expect(shown()).toEqual(["a", "c"]); expect(shown("canon")).toEqual(["a"]); expect(shown("all")).toEqual(["a", "b", "c"]);
});

it("knows which change moved something, so that moving it again changes that", () => {
  const times: Times = { states: [{ id: "s1", at: y(10), label: "Towed" }, { id: "s2", at: y(20), label: "Renamed" }, { id: "s3", at: y(30), label: "Towed again" }] }, states = { s1: { at: [1, 0, 0] as Vec }, s2: { label: "New" }, s3: { at: [2, 0, 0] as Vec } };
  expect([null, 5, 15, 25, 40].map((when) => movedBy(c, times, states, when))).toEqual([null, null, "s1", "s1", "s3"]);
});
