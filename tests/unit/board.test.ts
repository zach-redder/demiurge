import { describe, expect, it } from "vitest";
import * as b from "@/lib/board";
import { pastOf, redo, step, undo } from "@/lib/chart";

const note = (id: string, x = 0, y = 0, text = id): b.Card => ({ id, t: "note", at: [x, y], w: 200, text, accent: null }), page = (id: string, entryId: string, x = 0): b.Card => ({ id, t: "page", at: [x, 0], w: 256, entryId });
const start = () => b.addLine(b.addLine(b.addCards(b.emptyBoard(), note("a"), note("b", 400), page("p", "e1", 900)), "a", "b", "loves", "l1"), "b", "p", "", "l2"), none = new Map<string, number>();

describe("a board", () => {
  it("moves, changes and raises cards without touching the old board", () => {
    const s = start(), moved = b.moveCards(s, new Set(["a", "b"]), [10, 5]); expect(moved.cards.map((c) => c.at[0])).toEqual([10, 410, 900]); expect(s.cards[0].at).toEqual([0, 0]); expect(b.moveCards(s, new Set(["a"]), [0, 0])).toBe(s);
    expect(b.raiseCards(s, new Set(["a"])).cards.map((c) => c.id)).toEqual(["b", "p", "a"]); expect(b.raiseCards(s, new Set(["p"]))).toBe(s); expect(b.changeCard(s, "a", { text: "new" }).cards[0]).toMatchObject({ text: "new", at: [0, 0] });
  });
  it("draws one line between two cards, whichever way, and none to itself or to nothing", () => { const s = start(); expect(b.addLine(s, "b", "a")).toBe(s); expect(b.addLine(s, "a", "a")).toBe(s); expect(b.addLine(s, "a", "zzz")).toBe(s); expect(b.addLine(s, "a", "p").lines).toHaveLength(3); });
  it("takes lines away with their cards", () => { const s = b.removeCards(start(), new Set(["b"])); expect(s.cards.map((c) => c.id)).toEqual(["a", "p"]); expect(s.lines).toEqual([]); });
  it("copies cards with the lines among them", () => { const { board, ids } = b.copyCards(start(), new Set(["a", "b"]), [20, 20]); expect(ids).toHaveLength(2); expect(board.cards).toHaveLength(5); expect(board.lines).toHaveLength(3); expect(board.lines[2]).toMatchObject({ from: ids[0], to: ids[1], label: "loves" }); });
  it("turns a note into a page in the same place with the same lines, keeping what else it said", () => {
    const s = b.noteToPage(start(), "b", { id: "e2", title: "Something longer" }, 60); expect(s.cards[1]).toEqual({ id: "b", t: "page", at: [400, 0], w: b.usual.page, entryId: "e2" }); expect(s.lines).toHaveLength(2); expect(s.cards.at(-1)).toMatchObject({ t: "note", text: "b", at: [400, 76] }); expect(b.noteToPage(start(), "b", { id: "e2", title: "b" }, 60).cards).toHaveLength(3);
  });
  it("knows its pages, files and words", () => { const s = b.addCards(start(), { id: "i", t: "picture", at: [0, 0], w: 10, h: 10, file: "f1" }); expect([...b.pagesOn(s)]).toEqual(["e1"]); expect([...b.filesOn(s)]).toEqual(["f1"]); expect(b.wordsOnBoard(s)).toBe("a\nb\nloves"); expect(b.pagesOn(null).size).toBe(0); expect(b.wordsOnBoard(undefined)).toBe(""); });
  it("undoes and redoes like a map does", () => { let p = pastOf(start()); for (let i = 0; i < 4; i++) p = step(p, b.moveCards(p.now, new Set(["a"]), [1, 0]), "drag"); expect(p.now.cards[0].at[0]).toBe(4); p = undo(p); expect(p.now.cards[0].at[0]).toBe(0); expect(redo(p).now.cards[0].at[0]).toBe(4); });
});
describe("where things go", () => {
  it("finds the nearest free spot, the very place when it's empty", () => { expect(b.freeSpot([], [100, 100], [0, 0])).toEqual([-50, -50]); const taken = [{ x: -50, y: -50, w: 100, h: 100 }], at = b.freeSpot(taken, [100, 100], [0, 0]); expect(b.touches({ x: at[0], y: at[1], w: 100, h: 100 }, taken[0], 16)).toBe(false); expect(Math.hypot(at[0] + 50, at[1] + 50)).toBeLessThan(250); });
  it("draws lines from edge to edge", () => { const { d, middle } = b.lineBetweenBoxes({ x: 0, y: 0, w: 100, h: 100 }, { x: 300, y: 0, w: 100, h: 100 }); expect(d).toBe("M100.0 50.0Q200.0 50.0 300.0 50.0"); expect(middle).toEqual([200, 50]); expect(b.lineBetweenBoxes({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: 10 }).d).not.toContain("NaN"); });
  it("zooms towards the pointer, within limits, and fits everything", () => {
    const v = { x: 0, y: 0, zoom: 1 }, z = b.zoomed(v, 1.5, [100, 50]); expect(b.onBoard(z, [100, 50])).toEqual(b.onBoard(v, [100, 50])); expect(b.zoomed(v, 99, [0, 0]).zoom).toBe(b.CLOSEST); expect(b.zoomed(v, 0.001, [0, 0]).zoom).toBe(b.FARTHEST);
    const all = b.boxAround(start().cards.map((c) => b.boxOf(c, none))), f = b.fitted(all, [800, 600]); expect(f.zoom).toBeLessThan(1); expect(b.onBoard(f, [0, 0])[0]).toBeLessThan(0); expect(b.fitted(null, [800, 600])).toEqual({ x: 400, y: 300, zoom: 1 });
  });
});
it("reads the relation off a line's words, both ways round", () => {
  const relations = [{ id: "1", key: "related", name: "related to", inverse: "related to" }, { id: "2", key: "parent", name: "parent of", inverse: "child of" }, { id: "3", key: "mentions", name: "mentions", inverse: "mentioned in" }];
  expect(b.relationFor("Parent of?", relations)).toEqual({ id: "2", backwards: false, named: true }); expect(b.relationFor("is child of", relations)).toEqual({ id: "2", backwards: true, named: true }); expect(b.relationFor("maybe enemies", relations)).toEqual({ id: "1", backwards: false, named: false }); expect(b.relationFor("mentions", relations)?.id).toBe("1"); expect(b.relationFor("x", [])).toBeNull();
});
it("carries cards over the clipboard, and nothing that isn't one", () => {
  const s = b.addCards(start(), { id: "i", t: "picture", at: [0, 0], w: 10, h: 10, file: "f1" }); expect(b.unpacked(b.packed(s, new Set(["a", "b", "i"])))).toEqual({ cards: [s.cards[0], s.cards[1], s.cards[3]], lines: [s.lines[0]] });
  for (const bad of ["", "hello", "{}", '{"cards":[],"lines":[]}', '{"cards":[{"id":"1","t":"note"}],"lines":[]}', '{"cards":[null],"lines":[null]}']) expect(b.unpacked(bad), bad).toBeNull();
});
