import { describe, expect, it } from "vitest";
import { assetsIn, countWords, docOf, flagsIn, headingsIn, mentionsIn, paragraph, plainText, sentenceAt, type Doc } from "@/lib/doc";

const t = (text: string, marks?: Doc["marks"]): Doc => ({ type: "text", text, marks });
const m = (id: string, title: string, label?: string): Doc => ({ type: "mention", attrs: { id, title, label } });
const p = (...content: Doc[]): Doc => ({ type: "paragraph", content });

describe("reading documents", () => {
  it("gives one line per block, using current titles", () => {
    const doc = docOf(p(t("Born on "), m("a", "Old Name"), t(".")), { type: "bulletList", content: [{ type: "listItem", content: [paragraph("One")] }, { type: "listItem", content: [paragraph("Two")] }] });
    expect(plainText(doc, (id) => (id === "a" ? "Harrowmere" : undefined))).toBe("Born on Harrowmere.\nOne\nTwo");
    expect(plainText(null)).toBe("");
  });
  it("finds each mention with its own sentence", () => {
    const doc = docOf(p(t("It was cold. Ilse left "), m("h", "Harrowmere"), t(" at dawn. She missed "), m("h", "Harrowmere"), t("! Then "), m("g", "The Glaziers", "they"), t(" came.")));
    expect(mentionsIn(doc)).toEqual(new Map([["h", ["Ilse left Harrowmere at dawn.", "She missed Harrowmere!"]], ["g", ["Then they came."]]]));
  });
  it("finds mentions deep inside tables and toggles, and embedded cards", () => {
    const doc = docOf({ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [p(m("x", "X"))] }] }] }, { type: "entryCard", attrs: { id: "y" } });
    expect([...mentionsIn(doc).keys()]).toEqual(["x", "y"]);
    expect(mentionsIn(doc).get("y")).toEqual([]);
  });
  it("shortens very long sentences around the mention", () => {
    const text = `${"word ".repeat(100)}Harrowmere${" word".repeat(100)}`, at = text.indexOf("Harrow");
    const s = sentenceAt(text, at, at + 10);
    expect(s).toContain("Harrowmere");
    expect(s.length).toBeLessThanOrEqual(242);
    expect(s.startsWith("…") && s.endsWith("…")).toBe(true);
  });
  it("finds assets, flags and headings", () => {
    const flag = { type: "flag", attrs: { id: "f1" } };
    const doc = docOf(
      { type: "heading", attrs: { level: 2 }, content: [t("History")] }, { type: "image", attrs: { assetId: "i" } }, { type: "gallery", attrs: { assetIds: ["g1", "i"] } },
      p(t("The "), t("salt ", [flag]), t("road", [flag, { type: "bold" }])),
    );
    expect([...assetsIn(doc)]).toEqual(["i", "g1"]);
    expect(flagsIn(doc)).toEqual(new Map([["f1", "salt road"]]));
    expect(headingsIn(doc)).toEqual([{ level: 2, text: "History" }]);
  });
  it("counts words in any script", () => {
    expect(countWords("Ilse’s well-worn boots — två öar.")).toBe(5);
    expect(countWords("")).toBe(0);
  });
});
