import { describe, expect, it } from "vitest";
import * as c from "@/lib/chart";

const area = (id: string, points: c.Point[]): c.Area => ({ id, t: "area", points, ink: "land", texture: "none", smooth: false, rough: 0, soft: 0, opacity: 1, edge: null, width: 2, shore: false });
const label = (id: string, at: c.Point, more: Partial<c.Label> = {}): c.Label => ({ id, t: "label", at, text: "Test", font: "display", italic: false, size: 40, spacing: 0, turn: 0, ink: "chalk", curve: null, ...more });
const square: c.Point[] = [[0, 0], [100, 0], [100, 100], [0, 100]];

describe("shapes", () => {
  it("keeps the corners of a freehand line and drops the rest", () => { const p: c.Point[] = [...Array.from({ length: 50 }, (_, i): c.Point => [i, 0]), ...Array.from({ length: 50 }, (_, i): c.Point => [49, i])]; expect(c.simplify(p, 1)).toEqual([[0, 0], [49, 0], [49, 49]]); });
  it("survives a stroke of 200,000 points", () => expect(c.simplify(Array.from({ length: 200000 }, (_, i): c.Point => [i, (i % 2) * 0.1]), 1)).toHaveLength(2));
  it("handles a stroke that comes back to its start", () => expect(c.simplify([...square, [0, 0]], 1)).toHaveLength(5));
  it("makes a coast ragged in the same way every time, through the points that were drawn", () => {
    const a = c.roughen(square, 0.6, "one", true); expect(a).toEqual(c.roughen(square, 0.6, "one", true)); expect(a).not.toEqual(c.roughen(square, 0.6, "two", true)); for (const p of square) expect(a).toContainEqual(p); expect(a.length).toBeGreaterThan(40);
  });
  it("writes straight, smooth, open and closed paths", () => {
    expect(c.pathOf(square, { closed: true })).toBe("M0 0L100 0L100 100L0 100Z"); expect(c.pathOf(square, { closed: true, smooth: true }).match(/C/g)).toHaveLength(4); expect(c.pathOf(square, { smooth: true }).match(/C/g)).toHaveLength(3); expect(c.pathOf([])).toBe(""); expect(c.pathOf([[1, 2], [3, 4]], { smooth: true })).toBe("M1 2L3 4");
  });
  it("never sets a name upside down", () => { expect(c.readable([[100, 0], [0, 0]])).toEqual([[0, 0], [100, 0]]); expect(c.readable([[0, 0], [100, 0]])).toEqual([[0, 0], [100, 0]]); });
});
describe("moving, resizing and turning", () => {
  it("moves everything an item is made of", () => { expect(c.bounds(c.moved(area("a", square), 10, 5))).toEqual({ x: 10, y: 5, w: 100, h: 100 }); expect(c.moved(label("l", [0, 0], { curve: [[0, 0], [9, 9]] }), 1, 1)).toMatchObject({ at: [1, 1], curve: [[1, 1], [10, 10]] }); });
  it("resizes a group from one box into another", () => { const from = { x: 0, y: 0, w: 100, h: 100 }, to = { x: 0, y: 0, w: 200, h: 200 }; expect(c.bounds(c.resized(area("a", square), from, to))).toEqual(to); expect(c.resized(label("l", [50, 50]), from, to)).toMatchObject({ at: [100, 100], size: 80 }); });
  it("doesn't fall over on something with no width", () => expect(c.resized(area("a", [[5, 0], [5, 10]]), { x: 5, y: 0, w: 0, h: 10 }, { x: 5, y: 0, w: 0, h: 20 })).toMatchObject({ points: [[5, 0], [5, 20]] }));
  it("turns an item about a point and keeps the angle between 0 and 360", () => { expect(c.rotated(label("l", [100, 0]), 90, [0, 0])).toMatchObject({ at: [0, 100], turn: 90 }); expect(c.rotated(label("l", [0, 0], { turn: 10 }), -30, [0, 0])).toMatchObject({ turn: 340 }); });
});
describe("a drawing", () => {
  const start = () => { const d = c.newDrawing("world"), [a, b] = d.layers; return { d: c.addItems(c.addItems(d, a.id, [area("a", square), area("b", square), area("c", square)]), b.id, [label("l", [0, 0])]), a: a.id, b: b.id }; };
  const order = (d: c.Drawing) => d.layers[0].items.map((i) => i.id).join("");
  it("leaves the old drawing alone, and layers that didn't change stay the same object", () => { const { d } = start(), next = c.changeItems(d, new Set(["l"]), (i) => c.moved(i, 5, 5)); expect(d.layers[1].items[0]).toMatchObject({ at: [0, 0] }); expect(next.layers[1].items[0]).toMatchObject({ at: [5, 5] }); expect(next.layers[0]).toBe(d.layers[0]); });
  it("moves items forward and back, also several at once and at the ends", () => { const { d } = start(); expect(order(c.shiftItems(d, new Set(["a"]), 1))).toBe("bac"); expect(order(c.shiftItems(d, new Set(["a", "b"]), 1))).toBe("cab"); expect(order(c.shiftItems(d, new Set(["c"]), 1))).toBe("abc"); expect(order(c.shiftItems(d, new Set(["b", "c"]), -1))).toBe("bca"); });
  it("moves items between layers without losing any", () => { const { d, b } = start(), next = c.moveToLayer(d, new Set(["a", "c"]), b); expect(next.layers[1].items.map((i) => i.id)).toEqual(["l", "a", "c"]); expect(c.itemsIn(next)).toHaveLength(4); });
  it("puts new things where they belong, never on a locked or hidden layer", () => {
    const d = c.newDrawing("world"), name = (id: string | null) => d.layers.find((l) => l.id === id)?.name; expect(name(c.layerFor(d, "label"))).toBe("Labels"); expect(name(c.layerFor(d, "line", "river"))).toBe("Water"); expect(name(c.layerFor(d, "area", "land"))).toBe("Land"); expect(name(c.layerFor(d, "pin"))).toBe("Places");
    const shut = { ...d, layers: d.layers.map((l) => ({ ...l, locked: true })) }; expect(c.layerFor(shut, "pin")).toBeNull();
  });
  it("knows its pins and files", () => { const { d, a } = start(), next = c.addItems(d, a, [{ id: "p", t: "pin", at: [0, 0], entryId: "e1", named: true, size: 40 }, { id: "i", t: "picture", at: [0, 0], w: 10, h: 10, turn: 0, file: "f1", opacity: 1 }]); expect([...c.pinsIn(next)]).toEqual(["e1"]); expect([...c.filesIn(next)]).toEqual(["f1"]); expect(c.wordsOn(next)).toBe("Test"); expect(c.pinsIn(null).size).toBe(0); });
  it("undoes and redoes, counting one drag as one step", () => {
    const { d } = start(), shift = (x: c.Drawing) => c.changeItems(x, new Set(["l"]), (i) => c.moved(i, 1, 0)), at = (p: c.Past) => (p.now.layers[1].items[0] as c.Label).at[0];
    let p = c.pastOf(d); for (let i = 0; i < 5; i++) p = c.step(p, shift(p.now), "drag1"); p = c.step(p, shift(p.now), "drag2"); expect(at(p)).toBe(6); p = c.undo(p); expect(at(p)).toBe(5); p = c.undo(p); expect(at(p)).toBe(0); expect(c.undo(p)).toBe(p); p = c.redo(c.redo(p)); expect(at(p)).toBe(6); p = c.step(c.undo(p), shift(p.now)); expect(p.ahead).toHaveLength(0);
  });
});
