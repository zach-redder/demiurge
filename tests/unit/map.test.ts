import { describe, expect, it } from "vitest";
import type { Calendar, Times } from "@/lib/calendar";
import { inView, labelReach, lookOf, nowOf, openView, shipShown, styleLayer, typeLayer, ownLayer, type Vec } from "@/lib/map";
import { along, curve, distance, measure, memberBlobs, orbitAt, placer, roads, routeBetween, scatter } from "@/lib/space";
import { daysIn, onLine, timetable, whereabouts } from "@/lib/travel";

const c: Calendar = { eras: [{ id: "a", years: 100 }, { id: "b", years: null }], parts: [{ name: "Wet", days: 100 }, { name: "Dry", days: 100 }], partName: "Season", dayName: "Day", yearName: "Year" };
const near = (a: Vec, b: Vec, by = 1e-6) => expect(distance(a, b)).toBeLessThan(by);

describe("placing", () => {
  const body = (id: string, at: Vec, parentId: string | null = null, orbit = null as null | { radius: number; tilt: number; speed: number; phase: number }) => ({ id, at, parentId, orbit });
  it("keeps what is attached at the same distance from what it's attached to", () => {
    const p = placer([body("gate", [2, 0, 0], "world"), body("world", [10, 5, 0])]);
    near(p.place(0).get("gate")!, [12, 5, 0]);
  });
  it("sends moons round, and anything attached to the moon with them", () => {
    const p = placer([body("gate", [0, 1, 0], "moon"), body("moon", [0, 0, 0], "world", { radius: 4, tilt: 0, speed: 1, phase: 0 }), body("world", [10, 0, 0])]);
    near(p.place(0).get("moon")!, [14, 0, 0]);
    near(p.place(30).get("moon")!, [6, 0, 0]);
    near(p.at.get("gate")!, [6, 1, 0]);
    expect([...p.moves].sort()).toEqual(["gate", "moon"]);
  });
  it("survives two things orbiting each other", () => {
    const o = { radius: 1, tilt: 0, speed: 1, phase: 0 }, p = placer([body("a", [1, 0, 0], "b", o), body("b", [2, 0, 0], "a", o)]);
    for (const at of p.place(3).values()) expect(at.every(Number.isFinite)).toBe(true);
  });
  it("orbits a fixed spot when there's no parent, and stretches for comets", () => {
    const p = placer([body("comet", [5, 0, 0], null, { radius: 2, tilt: 0, speed: 1, phase: 0 })]);
    near(p.place(0).get("comet")!, [7, 0, 0]);
    const o = { radius: 10, tilt: 0, speed: 1, phase: 0, stretch: 0.8 };
    expect(Math.hypot(...orbitAt(o, 0))).toBeCloseTo(2);
    expect(Math.hypot(...orbitAt(o, 30))).toBeCloseTo(18);
  });
});

describe("curves", () => {
  const pts: Vec[] = [[0, 0, 0], [10, 0, 0], [10, 10, 0], [10.1, 10, 0]];
  it("passes through every point", () => { const { line, marks } = curve(pts); marks.forEach((m, i) => near(line[m], pts[i], 1e-3)); });
  it("doesn't fold when two points are the same", () => expect(curve([[0, 0, 0], [0, 0, 0], [5, 0, 0]]).line.flat().every(Number.isFinite)).toBe(true));
  it("bows between only two points, and starts and ends on them", () => { const { line } = curve([[0, 0, 0], [10, 0, 0]]); near(line[0], [0, 0, 0]); near(line.at(-1)!, [10, 0, 0]); expect(line[14][1]).toBeGreaterThan(0); });
  it("finds the place a share of the way along", () => { const m = measure([[0, 0, 0], [1, 0, 0], [10, 0, 0]]); near(along(m, 0.5).at, [5, 0, 0]); near(along(m, 2).at, [10, 0, 0]); });
});

describe("regions", () => {
  it("fills the gap between far members and stays inside its spheres", () => {
    const blobs = memberBlobs([[0, 0, 0], [30, 0, 0], [31, 0, 0]], 5);
    expect(blobs.length).toBeGreaterThan(3);
    const dots = scatter(blobs, 200, "x");
    for (let i = 0; i < dots.length; i += 3) expect(blobs.some((b) => distance(b.at, [dots[i], dots[i + 1], dots[i + 2]]) <= b.r + 1e-3)).toBe(true);
    expect(scatter(blobs, 200, "x")).toEqual(dots);
  });
  it("is empty with no members", () => { expect(memberBlobs([], 5)).toEqual([]); expect(scatter([], 100, "x")).toHaveLength(0); });
});

describe("routes", () => {
  const path = (id: string, ...stops: (string | Vec)[]) => { const where: Record<string, Vec> = { A: [0, 0, 0], B: [10, 0, 0], C: [20, 0, 0], D: [0, 50, 0] }, points = stops.map((s, i) => (typeof s === "string" ? { id: String(i), at: where[s], on: s } : { id: String(i), at: s })); return { id, points, ...curve(points.map((p) => p.at)) }; };
  const net = roads([path("one", "A", "B"), path("two", "C", [15, 1, 0], "B"), path("far", "A", "D", "C")]);
  it("follows drawn paths, either way, by the shortest", () => { const r = routeBetween(net, "A", "C")!; near(r[0], [0, 0, 0]); near(r.at(-1)!, [20, 0, 0]); expect(measure(r).length).toBeLessThan(25); });
  it("says when nothing joins two places", () => expect(routeBetween(net, "A", "Z")).toBeNull());
});

describe("journeys", () => {
  const y = (year: number, part?: number) => ({ era: "a", year, ...(part === undefined ? {} : { part }) });
  const legs = timetable(c, [{ id: "1", placeId: "A", arrives: y(1), leaves: y(3) }, { id: "2", placeId: "B", arrives: null, leaves: null }, { id: "3", placeId: "C", arrives: y(7), leaves: null }]);
  it("spaces undated stops between dated ones", () => expect(legs).toEqual([{ placeId: "A", in: 0, out: 2 }, { placeId: "B", in: 4, out: 4 }, { placeId: "C", in: 6, out: 6 }]));
  it("knows where a traveller is", () => {
    expect(whereabouts(legs, -1)).toBeNull();
    expect(whereabouts(legs, 1)).toEqual({ stop: 0, share: 0 });
    expect(whereabouts(legs, 3)).toEqual({ stop: 0, share: 0.5 });
    expect(whereabouts(legs, 99)).toEqual({ stop: 2, share: 0 });
  });
  it("spreads stops that share a year across it, in order", () => {
    const t = timetable(c, [1, 2, 3].map((n) => ({ id: String(n), placeId: String(n), arrives: y(5), leaves: null }))).map((l) => l.in);
    expect(t[0]).toBe(4); expect(t[1]).toBeGreaterThan(t[0]); expect(t[2]).toBeGreaterThan(t[1]); expect(t[2]).toBeLessThan(5);
  });
  it("never runs backwards, and is empty without dates", () => {
    const t = timetable(c, [{ id: "1", placeId: "A", arrives: y(9), leaves: null }, { id: "2", placeId: "B", arrives: y(2), leaves: null }]);
    expect(t[1].in).toBeGreaterThanOrEqual(t[0].out);
    expect(timetable(c, [{ id: "1", placeId: "A", arrives: null, leaves: null }])).toEqual([]);
  });
});

describe("lines", () => {
  const ferry = { stops: 3, legs: [2, 4], every: null, loop: false };
  it("goes there and back", () => {
    expect(onLine(ferry, 0, 1, 1)).toEqual({ from: 0, to: 1, share: 0.5 });
    expect(onLine(ferry, 0, 1, 8)).toEqual({ from: 2, to: 1, share: 0.5 });
    expect(onLine(ferry, 0, 1, 12)).toEqual({ from: 0, to: 1, share: 0 });
  });
  it("goes round, and spaces its ships", () => {
    expect(onLine({ ...ferry, loop: true }, 0, 1, 8)).toEqual({ from: 2, to: 0, share: 0.5 });
    expect(onLine(ferry, 1, 2, 7)).toEqual({ from: 0, to: 1, share: 0.5 });
    expect(onLine({ ...ferry, stops: 1 }, 0, 1, 0)).toBeNull();
  });
  it("reads days from loose writing", () => expect(daysIn("3, 5 and 2.5 days")).toEqual([3, 5, 2.5]));
});

describe("time", () => {
  const times: Times = { from: { era: "a", year: 10 }, to: { era: "a", year: 50 }, states: [{ id: "s2", at: { era: "a", year: 30 }, label: "Dark" }, { id: "s1", at: { era: "a", year: 20 }, label: "Drifts" }] };
  const states = { s1: { at: [9, 0, 0] as Vec, look: { color: "ember" } }, s2: { look: { glow: 0 }, label: "The dark one" } };
  it("hides what isn't there yet or any more", () => { expect(nowOf(c, times, states, 5).there).toBe(false); expect(nowOf(c, times, states, 60).there).toBe(false); expect(nowOf(c, times, states, 12).there).toBe(true); });
  it("adds up changes in the order they happened", () => {
    expect(nowOf(c, times, states, 25)).toMatchObject({ look: { color: "ember" }, at: [9, 0, 0], label: null });
    expect(nowOf(c, times, states, 35)).toMatchObject({ look: { color: "ember", glow: 0 }, at: [9, 0, 0], label: "The dark one" });
  });
  it("shows everything when no moment is chosen", () => expect(nowOf(c, times, states, null)).toMatchObject({ there: true, look: {} }));
  it("can take something away and bring it back", () => {
    const s = { s1: { hidden: true }, s2: { hidden: false } };
    expect(nowOf(c, times, s, 25).there).toBe(false); expect(nowOf(c, times, s, 35).there).toBe(true);
  });
});

describe("views", () => {
  const o = { id: "o", styleId: "road", layers: ["mine", "yours"], viewId: null };
  it("follows type, style, custom layers and hidden objects", () => {
    const seen = (hiddenLayers: string[], hidden: string[] = []) => inView(o, "t", { ...openView, hiddenLayers, hidden }, null);
    expect(seen([])).toBe(true); expect(seen([typeLayer("t")])).toBe(false); expect(seen([styleLayer("road")])).toBe(false);
    expect(seen([ownLayer("mine")])).toBe(true); expect(seen([ownLayer("mine"), ownLayer("yours")])).toBe(false); expect(seen([], ["o"])).toBe(false);
  });
  it("keeps overlays inside their own view", () => { expect(inView({ ...o, viewId: "v" }, "t", openView, null)).toBe(false); expect(inView({ ...o, viewId: "v" }, "t", openView, "v")).toBe(true); });
  it("picks ships by role, owner or hand", () => {
    const s = { id: "s", role: "Ferry", ownerIds: ["f"] };
    expect([{ show: "all" as const }, { show: "none" as const }, { show: "role" as const, role: "Ferry" }, { show: "owner" as const, id: "x" }, { show: "some" as const, ids: ["s"] }].map((f) => shipShown(s, f))).toEqual([true, false, true, false, true]);
  });
  it("layers looks, and shows bigger names from further away", () => { expect(lookOf({ kind: "star", size: 3 }, { size: 5 }, { color: "ember" })).toMatchObject({ kind: "star", size: 5, color: "ember" }); expect(labelReach(9)).toBeGreaterThan(labelReach(2) * 3); });
});
