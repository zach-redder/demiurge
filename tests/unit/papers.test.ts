import { describe, expect, it } from "vitest";
import { docOf, paragraph, type Doc } from "@/lib/doc";
import { handbookPaper, manuscriptPaper, pagePaper, proseBlocks, scriptBlocks, scriptPages, scriptPaper } from "@/lib/papers";
import { layOut, monoWidth, type Block, type Page } from "@/lib/print";

const line = (kind: string, text: string): Doc => ({ type: "line", attrs: { kind }, content: text ? [{ type: "text", text }] : [] });
const words = (b: Block): string => (b.kind === "text" ? b.runs.map((r) => r.text).join("") : b.kind === "row" ? b.cells.map((c) => words(c.block)).join(" | ") : `[${b.id}]`);
const said = (p: Page) => p.items.flatMap((i) => (i.kind === "line" ? [i.pieces.map((x) => x.text).join("")] : []));
const base = { byline: "Sample Writer", size: "letter" as const };

describe("a script on paper", () => {
  const doc = docOf(line("heading", "int. kiln - night"), line("action", "Heat."), line("character", "Tamsin (V.O.)"), line("parenthetical", "(quietly)"), line("dialogue", "Listen to it."), line("transition", "cut to:"));
  it("puts names, headings and transitions in capitals, and brackets round directions once", () => expect(scriptBlocks(doc).map(words)).toEqual(["INT. KILN - NIGHT", "Heat.", "TAMSIN (V.O.)", "(quietly)", "Listen to it.", "CUT TO:"]));
  it("knows who is speaking, without the note after the name", () => expect(scriptBlocks(doc)[4]).toMatchObject({ speaker: "TAMSIN" }));
  it("numbers comic pages, and panels afresh on each", () => expect(scriptBlocks(docOf(line("page", "Ice"), line("panel", "A heron."), line("panel", ""), line("page", ""), line("panel", "Smoke."), line("sound", "krak"))).map(words)).toEqual(["PAGE 1  Ice", "Panel 1. A heron.", "Panel 2. ", "PAGE 2", "Panel 1. Smoke.", "SFX: KRAK"]));
  it("keeps a poem's spaces and empty lines", () => expect(scriptBlocks(docOf(line("text", "    in"), line("text", ""), line("text", "out"))).map(words)).toEqual(["    in", "", "out"]));
  it("counts pages, and none for an empty script", () => {
    expect(scriptPages(docOf(line("action", "")), "screenplay")).toBe(0); expect(scriptPages(doc, "screenplay")).toBe(1);
    expect(scriptPages(docOf(...Array.from({ length: 100 }, () => line("action", "One line."))), "screenplay")).toBe(4);
  });
  it("starts numbering a script's second page with 2", () => { const p = scriptPaper({ ...base, title: "Raft", mode: "screenplay", note: "", scripts: [{ title: "Draft", doc }] }); expect(p).toMatchObject({ cover: 1, numbersFrom: 3 }); expect(layOut(p, monoWidth)).toHaveLength(2); });
});
describe("a manuscript", () => {
  const paper = manuscriptPaper({ ...base, title: "The Sample", words: 4321, chapters: [{ title: "One", scenes: [docOf(paragraph("First.")), docOf(paragraph("Second."))] }, { title: "Two", scenes: [docOf(paragraph("Third."))] }] }), pages = layOut(paper, monoWidth).map(said);
  it("starts each chapter on a page and marks a break between scenes", () => { expect(pages).toHaveLength(3); expect(pages[1]).toEqual(["One", "First.", "#", "Second."]); expect(pages[2]).toEqual(["Two", "Third."]); });
  it("rounds the word count and carries the surname", () => { expect(pages[0].join(" ")).toContain("About 4,300 words"); expect(paper.header).toBe("Writer / The Sample"); });
  it("runs a story without chapters on from its title", () => expect(layOut(manuscriptPaper({ ...base, title: "Short", words: 2, chapters: [{ title: null, scenes: [docOf(paragraph("Go."))] }] }), monoWidth)).toHaveLength(1));
});
describe("a page of the world", () => {
  it("leaves nothing of the text behind", () => {
    const list: Doc = { type: "bulletList", content: [{ type: "listItem", content: [paragraph("Sand")] }] }, cell = (t: string): Doc => ({ type: "tableCell", content: [paragraph(t)] });
    const doc = docOf({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Trade" }] }, list, { type: "callout", content: [paragraph("Careful")] }, { type: "table", content: [{ type: "tableRow", content: [cell("a"), cell("b")] }] }, { type: "details", content: [{ type: "detailsSummary", content: [{ type: "text", text: "More" }] }, { type: "detailsContent", content: [paragraph("Hidden")] }] }, { type: "paragraph", content: [{ type: "mention", attrs: { id: "x", title: "Cinderwick" } }] });
    expect(proseBlocks(doc).map(words)).toEqual(["Trade", "•  Sand", "Careful", "a | b", "More", "Hidden", "Cinderwick"]);
  });
  it("keeps a short list of facts on one page", () => {
    const facts = Array.from({ length: 6 }, (_, i) => ({ label: `L${i}`, value: "v" }));
    for (let n = 20; n < 40; n++) { const pages = layOut(pagePaper({ size: "letter", pics: new Map(), section: { title: "A", sections: [{ title: "B", summary: "x\n".repeat(n) }, { title: "C", facts }] } }), monoWidth).map(said); expect(pages.filter((p) => p.some((l) => /^L\d$/.test(l))), `${n}`).toHaveLength(1); }
  });
  it("skips pictures it has no file for, and fits those it has", () => { const s = { title: "A", image: "p" }; expect(pagePaper({ size: "a4", section: s, pics: new Map() }).blocks).toHaveLength(1); expect(pagePaper({ size: "a4", section: s, pics: new Map([["p", { width: 4000, height: 1000 }]]) }).blocks[1]).toMatchObject({ kind: "image", width: 468, height: 117 }); });
});
describe("a handbook", () => {
  it("says in its contents the page each chapter is on", () => {
    const long = docOf(...Array.from({ length: 90 }, (_, i) => paragraph(`Line ${i}`))), chapters = [{ title: "Fire", body: long }, { title: "Ash" }, { title: "Ice", body: long }];
    const pages = layOut(handbookPaper({ ...base, title: "Book", subtitle: "", image: null, chapters, pics: new Map(), measure: monoWidth }), monoWidth).map(said), listed = pages[1].slice(1);
    for (const [i, c] of chapters.entries()) { expect(listed[i * 2]).toBe(c.title); expect(pages[Number(listed[i * 2 + 1])][0], "numbers begin after the cover").toBe(c.title); }
  });
});
