import { describe, expect, it } from "vitest";
import { pack, rulerStep } from "@/lib/lanes";
import { precisionOf, whenAt } from "@/lib/release";
import { byPhase, byYear, layLine, matches, noFilters, releaseYear, type Slated } from "@/lib/slate";
import { agesIn, knowledgeOf, placementOf, QUIET_AFTER, warningsFor } from "@/lib/threads";

const piece = (id: string, release: string | null, phaseId: string | null = null, headliner = false): Slated & { release: string } => ({ id, release: release as string, phaseId, headliner });
const phase = (id: string, opens: string | null = null, closes: string | null = null) => ({ id, title: id, accent: null, summary: "", opens, closes });

describe("phases on the slate", () => {
  const pieces = [piece("late", "2033", "two"), piece("early", "2030-S1", "one"), piece("free", "2031"), piece("undated", null, "one")];
  it("stand in the order they begin, with what belongs to none in its own panel", () => {
    const panels = byPhase(pieces, [phase("two"), phase("one"), phase("someday")]);
    expect(panels.map((p) => [p.id, p.pieces.map((x) => x.id)])).toEqual([["one", ["early"]], ["none", ["free"]], ["two", ["late"]], ["someday", []]]);
    expect(panels.at(-1)!.range[0]).toBe(panels[2].range[1]);
  });
  it("reach from opening to closing even where nothing is out", () => expect(byPhase([], [phase("one", "2030", "2032")])[0].range).toEqual([Date.UTC(2030, 0), Date.UTC(2033, 0)]));
  it("give way to years", () => expect(byYear(pieces, []).map((p) => p.title)).toEqual(["2030", "2031", "2033"]));
  it("count release years from the first", () => expect(releaseYear("2033", pieces)).toBe(4));
});

describe("the line", () => {
  const o = { width: 1000, card: (p: Slated) => (p.headliner ? 260 : 200), gap: 16, step: 90 }, range: [number, number] = [Date.UTC(2030, 0), Date.UTC(2032, 0)];
  const crowd = Array.from({ length: 14 }, (_, i) => piece(String(i), "2031-06", null, i % 5 === 0));
  it("puts a lone piece at its date", () => { const l = layLine([piece("a", "2031")], range, o), [a] = l.items; expect(l.width).toBe(1000); expect(whenAt(l.timeAt(a.x), "year")).toBe("2031"); });
  it("never lets cards on the same side touch, and grows when it must", () => {
    for (const list of [crowd, crowd.slice(0, 5)]) {
      const l = layLine(list, range, o);
      l.items.forEach((a, i) => {
        expect(a.x - o.card(a.piece) / 2).toBeGreaterThanOrEqual(0); expect(a.x + o.card(a.piece) / 2).toBeLessThanOrEqual(l.width);
        const b = l.items[i + 2]; if (b) expect(b.x - a.x).toBeGreaterThanOrEqual((o.card(a.piece) + o.card(b.piece)) / 2 + o.gap - 1e-6);
      });
    }
    expect(layLine(crowd, range, o).width).toBeGreaterThan(1000);
  });
  it("reads a card's own place back as its own date", () => {
    const list = ["2030-S1", "2030-07", "2030-S2", "2031-S4"].map((r, i) => piece(String(i), r)), l = layLine(list, range, o);
    for (const i of l.items) expect(whenAt(l.timeAt(i.x), precisionOf(i.piece.release!))).toBe(i.piece.release);
    expect(l.timeAt(0)).toBeLessThan(range[0]);
    expect(l.xAt(l.timeAt(333))).toBeCloseTo(333);
  });
  it("copes with nothing on it", () => expect(layLine([], range, o)).toMatchObject({ width: 1000, items: [] }));
});

describe("filters", () => {
  const p = { medium: "Novel", seriesIds: ["s"], cast: ["c"], settings: [], stage: "Idea", headliner: false, canon: "Draft" };
  it("combine", () => {
    expect(matches(p, { ...noFilters, medium: ["Novel", "Film"], character: ["c"] })).toBe(true);
    expect(matches(p, { ...noFilters, medium: ["Novel"], place: ["x"] })).toBe(false);
    expect(matches(p, { ...noFilters, headliners: true })).toBe(false);
    expect(matches({ ...p, canon: "Retired" }, noFilters)).toBe(false);
  });
});

describe("threads and secrets", () => {
  const slate = Array.from({ length: 8 }, (_, i) => piece(`p${i}`, String(2030 + i)));
  it("warn about what was set up and forgotten", () => {
    expect(warningsFor([{ kind: "setup", pieceId: "p0" }], slate).map((w) => w.kind)).toEqual(["open", "quiet"]);
    expect(warningsFor([{ kind: "setup", pieceId: "p0" }, { kind: "development", pieceId: `p${7 - QUIET_AFTER + 1}` }], slate).map((w) => w.kind)).toEqual(["open"]);
    expect(warningsFor([{ kind: "setup", pieceId: "p0" }, { kind: "payoff", pieceId: "p1" }], slate)).toEqual([]);
    expect(warningsFor([], slate)).toEqual([]);
    expect(warningsFor([{ kind: "setup", pieceId: "undated" }], slate).map((w) => w.kind)).toEqual(["open"]);
  });
  it("know what an audience knows", () => {
    const beats = [{ kind: "hint" as const, pieceId: "p0" }, { kind: "hint" as const, pieceId: "p1" }, { kind: "reveal" as const, pieceId: "p3" }];
    expect(knowledgeOf(beats, new Set())).toEqual({ state: "hidden", hints: 0 });
    expect(knowledgeOf(beats, new Set(["p0", "p1"]))).toEqual({ state: "hinted", hints: 2 });
    expect(knowledgeOf(beats, new Set(["p0", "p3"])).state).toBe("revealed");
  });
});

describe("a piece's place in history", () => {
  const c = { eras: [{ id: "e", years: null }], parts: [] }, y = (year: number) => ({ era: "e", year });
  it("names the last thing that was over", () => {
    const events = [{ title: "Flood", times: { from: y(3) } }, { title: "Fire", times: { from: y(5), to: y(8) } }, { title: "Later", times: { from: y(12) } }];
    expect(placementOf(c, { from: y(7) }, events)).toEqual({ era: "e", after: "Flood" });
    expect(placementOf(c, { from: y(10) }, events)?.after).toBe("Fire");
    expect(placementOf(c, {}, events)).toBeNull();
  });
  it("shows ages, and none for the unborn or the dead", () => {
    expect(agesIn(c, { from: y(1) }, { from: y(20), to: y(23) })).toBe("19 to 22");
    expect(agesIn(c, { from: y(1), to: y(10) }, { from: y(20) })).toBeNull();
    expect(agesIn(c, { from: y(30) }, { from: y(20) })).toBeNull();
  });
});

describe("lanes", () => {
  it("share rows without touching", () => expect(pack([{ from: 0, to: 5 }, { from: 5, to: 9 }, { from: 3, to: 4 }]).map((i) => i.row)).toEqual([0, 1, 0]));
  it("rule in round numbers", () => expect([rulerStep(100, 80), rulerStep(10, 80), rulerStep(0.02, 80)]).toEqual([1, 10, 5000]));
});
