import { describe, expect, it } from "vitest";
import { breakLines, layOut, monoWidth, sheet, type Block, type Page, type Paper, type TextBlock } from "@/lib/print";

const text = (words: string, more: Partial<TextBlock> = {}): TextBlock => ({ kind: "text", runs: [{ text: words }], face: "mono", size: 12, lead: 12, ...more });
const paper = (blocks: Block[]): Paper => ({ title: "", header: "", numbersFrom: 1, cover: 0, face: "mono", sheet: sheet("letter"), blocks });
const said = (p: Page) => p.items.flatMap((i) => (i.kind === "line" ? [i.pieces.map((x) => x.text).join("")] : []));
const lay = (...blocks: Block[]) => layOut(paper(blocks), monoWidth), words = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `word${i + from}`).join(" ");

describe("breaking lines", () => {
  it("fits 65 letters of Courier on a line of six and a half inches", () => {
    expect(breakLines(text("a".repeat(65)), 468, monoWidth)).toHaveLength(1);
    expect(breakLines(text("a".repeat(66)), 468, monoWidth).map((l) => l.pieces[0].text.length)).toEqual([65, 1]);
  });
  it("never loses or repeats a word, whatever the width", () => {
    const all = words(300); for (const w of [40, 90, 333, 468]) expect(breakLines(text(all), w, monoWidth).map((l) => l.pieces.map((p) => p.text).join("")).join(w < 60 ? "" : " ").replace(/ /g, "")).toBe(all.replace(/ /g, ""));
  });
  it("keeps a word whole when its style changes halfway", () => {
    const lines = breakLines({ ...text(""), runs: [{ text: `${"a".repeat(62)} un` }, { text: "likely", italic: true }] }, 468, monoWidth);
    expect(lines).toHaveLength(2); expect(lines[1].pieces.map((p) => p.text)).toEqual(["un", "likely"]);
  });
  it("keeps every space of a poem", () => expect(breakLines(text("    in  here", { exact: true }), 468, monoWidth)[0].pieces[0].text).toBe("    in  here"));
  it("keeps empty lines", () => expect(breakLines(text("a\n\nb"), 468, monoWidth)).toHaveLength(3));
});
describe("laying out pages", () => {
  it("puts 54 lines on a page", () => expect(lay(...Array.from({ length: 55 }, (_, i) => text(`${i}`))).map((p) => p.items.length)).toEqual([54, 1]));
  it("never leaves a heading at the foot of a page", () => {
    const pages = lay(...Array.from({ length: 53 }, (_, i) => text(`${i}`)), text("INT. KILN", { keep: true }), text(words(60)));
    expect(said(pages[0])).not.toContain("INT. KILN"); expect(said(pages[1])[0]).toBe("INT. KILN");
  });
  it("leaves at least two lines of a paragraph on each side of a break", () => {
    for (let fill = 45; fill < 54; fill++) {
      const long = words(60), pages = lay(...Array.from({ length: fill }, () => text("x")), text(long)), foot = said(pages[0]).filter((l) => l !== "x").length, head = said(pages[1] ?? { items: [] }).length;
      expect(foot === 1 || head === 1, `after ${fill} lines: ${foot} and ${head}`).toBe(false);
      expect(pages.flatMap(said).filter((l) => l !== "x").join(" ")).toBe(long);
    }
  });
  it("says who is still speaking when speech runs over", () => {
    const pages = lay(...Array.from({ length: 48 }, () => text("x")), text("ILSE", { keep: true, left: 160 }), text(words(60), { left: 72, right: 144, speaker: "ILSE" }));
    expect(said(pages[0]).at(-1)).toBe("(MORE)"); expect(said(pages[1])[0]).toBe("ILSE (CONT’D)"); expect(pages[0].items).toHaveLength(54);
    expect(pages.flatMap(said).filter((l) => l.startsWith("word")).join(" ")).toBe(words(60));
  });
  it("starts a chapter on a page of its own, partway down", () => {
    const [, two] = lay(text("end"), text("Chapter", { newPage: 144 })), [line] = two.items; expect(line.y).toBe(72 + 144);
  });
  it("carries a block longer than a page across as many as it needs", () => {
    const long = words(3000), pages = lay(text("Title", { keep: true }), text(long, { keep: true })); expect(pages.length).toBeGreaterThan(5); expect(pages.flatMap(said).slice(1).join(" ")).toBe(long);
    for (const p of pages) for (const i of p.items) if (i.kind === "line") expect(i.y + i.lead).toBeLessThanOrEqual(720.01);
  });
  it("sets columns side by side and splits a long one", () => {
    const row = (a: string, b: string): Block => ({ kind: "row", cells: [{ x: 0, width: 220, block: text(a) }, { x: 240, width: 228, block: text(b) }] }), pages = lay(row("short", words(400)));
    expect(pages.length).toBeGreaterThan(1); expect(pages[0].items[0].y).toBe(pages[0].items[1].y);
    expect(pages.flatMap(said).filter((l) => l !== "short").join(" ")).toBe(words(400));
  });
  it("shrinks a picture taller than the page instead of cutting it", () => {
    const [p] = lay({ kind: "image", id: "a", width: 400, height: 2000 }), i = p.items[0]; if (i.kind !== "image") throw new Error("expected a picture"); expect(i.height).toBe(648); expect(i.width).toBeCloseTo(129.6);
  });
  it("puts a right-aligned line against the margin and a centered one in the middle", () => {
    const [p] = lay(text("CUT TO:", { align: "right" }), text("ab", { align: "center" })), x = (n: number) => { const i = p.items[n]; return i.kind === "line" ? i.pieces[0].x : 0; };
    expect(x(0)).toBeCloseTo(540 - 7 * 7.2); expect(x(1)).toBeCloseTo(306 - 7.2);
  });
});
