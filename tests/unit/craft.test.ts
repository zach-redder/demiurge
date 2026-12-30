import { describe, expect, it } from "vitest";
import { acrostic, comicPages, layoutFor, mirrored, outlineOf, pageLayouts, solveOrder, speakersIn, spread, syllables, withLayout } from "@/lib/craft";
import { docOf, type Doc } from "@/lib/doc";
const line = (kind: string, text = "", layout: string | null = null): Doc => ({ type: "line", attrs: { kind, layout }, ...(text ? { content: [{ type: "text", text }] } : {}) });

describe("scripts", () => {
  it("lists scenes and speakers", () => { const d = docOf(line("heading", "INT. DOCK"), line("character", "Mara (V.O.)"), line("character", "MARA"), line("heading", "EXT. PIER")); expect(outlineOf(d, "heading")).toEqual([{ index: 0, n: 1, text: "INT. DOCK" }, { index: 3, n: 2, text: "EXT. PIER" }]); expect(speakersIn(d)).toEqual(["MARA"]); });
});
describe("comic pages", () => {
  const d = docOf(line("panel", "Early"), line("page", "Storm", "nine"), line("panel", "a"), line("caption", "c"), line("panel", "b"));
  it("gathers panels under pages, even ones written before the first page", () => { expect(comicPages(d)).toMatchObject([{ index: -1, n: 1, panels: ["Early"] }, { index: 1, n: 2, text: "Storm", layout: "nine", panels: ["a", "b"] }]); expect(comicPages(withLayout(d, 1, "inset"))[1].layout).toBe("inset"); });
  it("finds a layout for any number of panels, and every layout fills the page exactly", () => {
    for (let n = 0; n < 15; n++) expect(layoutFor(n, null).panels).toHaveLength(Math.max(1, n)); expect(layoutFor(2, "nine").id).toBe("nine");
    for (const l of pageLayouts) if (l.id !== "inset") expect(l.panels.reduce((a, [, , w, h]) => a + w * h, 0), l.name).toBeCloseTo(1);
    expect(mirrored([0, 0, 0.45, 1])[0]).toBeCloseTo(0.55); expect(new Set(pageLayouts.map((l) => l.id)).size).toBe(pageLayouts.length);
  });
});
describe("poems", () => {
  it("reads down the first letters", () => { expect(acrostic(["  Salt", "“And”", "", "Tide"])).toBe("SA T"); });
  it("counts syllables well enough to help", () => { for (const [l, n] of [["the old bell", 3], ["Little candle", 4], ["she walked home", 3], ["wanted", 2], ["", 0], ["houses", 2]] as const) expect(syllables(l), l).toBe(n); });
});
describe("clues", () => {
  it("orders by what unlocks what, and finds the ones that can't be reached", () => {
    expect(solveOrder([{ id: "c", unlocks: [] }, { id: "a", unlocks: ["b", "c"] }, { id: "b", unlocks: ["c", "gone"] }])).toEqual({ steps: [["a"], ["b"], ["c"]], stuck: [], edges: [{ from: "a", to: "b" }, { from: "a", to: "c" }, { from: "b", to: "c" }] });
    expect(solveOrder([{ id: "a", unlocks: ["b"] }, { id: "b", unlocks: ["a"] }, { id: "x", unlocks: ["x"] }, { id: "ok", unlocks: [] }])).toMatchObject({ steps: [["ok"]], stuck: ["a", "b", "x"] });
  });
});
it("counts cards by cost, with copies", () => { expect(spread([{ value: "10", copies: 1 }, { value: "2", copies: 3 }, { value: "X", copies: 1 }, { value: "2", copies: 1 }])).toEqual([{ value: "2", count: 4 }, { value: "10", count: 1 }, { value: "X", count: 1 }]); });
