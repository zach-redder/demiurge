import { describe, expect, it } from "vitest";
import { inOrder, letterOf, matches, readList } from "@/lib/lexicon";

const speech = ["Noun", "Verb", "Adjective", "Number", "Name"], read = (s: string) => readList(s, "word", speech);
describe("reading a pasted word list", () => {
  it("takes the ways people write a list by hand", () => {
    expect(read("skell = ice\nun-skell - unsafe\nvash – ash\nlum: one\ntunnock")).toEqual([["skell", "ice"], ["un-skell", "unsafe"], ["vash", "ash"], ["lum", "one"], ["tunnock", ""]].map(([title, summary]) => ({ title, summary, facts: {} })));
  });
  it("finds the pronunciation and part of speech beside the word", () => {
    expect(read("skell /SKEL/ (n.) = ice\nhesk [hesk] (Verb) - to bank a fire")).toEqual([{ title: "skell", summary: "ice", facts: { sound: "SKEL", speech: "Noun" } }, { title: "hesk", summary: "to bank a fire", facts: { sound: "hesk", speech: "Verb" } }]);
    expect(read("skell (old) = ice")[0].title).toBe("skell (old)");
  });
  it("reads spreadsheet columns in any order when they have headings", () => { expect(read("Meaning\tWord\tPart of speech\tRoot idea\nice\tskell\tn.\tx").length).toBe(2); expect(read("Meaning\tWord\tPart of speech\tNotes\nice\tskell\tn.\tcold")).toEqual([{ title: "skell", summary: "ice", facts: { speech: "Noun", notes: "cold" } }]); });
  it("sorts out columns without headings, and keeps what's left as notes", () => { expect(read("skell\t/SKEL/\tnoun\tice\told word\talso cold")).toEqual([{ title: "skell", summary: "ice", facts: { sound: "SKEL", speech: "Noun", notes: "old word. also cold" } }]); });
  it("reads a Markdown table and skips empty lines", () => { expect(read("| Word | Meaning |\n| --- | --- |\n\n| skell | ice |\n")).toEqual([{ title: "skell", summary: "ice", facts: {} }]); });
  it("keeps every separator after the first as part of the meaning", () => { expect(read("a = b = c - d")[0]).toMatchObject({ title: "a", summary: "b = c - d" }); });
  it("reads phrases with their word-for-word meaning", () => { expect(readList("Phrase\tMeaning\tLiterally\tUsed\nVash na\tGood night\tash to\tat doors", "phrase")).toEqual([{ title: "Vash na", summary: "Good night", facts: { literal: "ash to", used: "at doors" } }]); });
  it("makes nothing of nothing", () => { expect(read("")).toEqual([]); expect(read(" \n = ice\n")).toEqual([]); });
});
describe("a lexicon", () => {
  it("finds words by any part, whatever the marks", () => { expect(matches("ice sk", "Skéll", "safe ice")).toBe(true); expect(matches("fire", "skell", null)).toBe(false); expect(matches("", "x")).toBe(true); });
  it("files words under plain letters, blanks last", () => { expect(["éra", "'oku", "12", "zed"].map(letterOf)).toEqual(["E", "O", "#", "Z"]); expect(inOrder(["zed", "", "Éra", "eel", "apple"], (x) => x)).toEqual(["apple", "eel", "Éra", "zed", ""]); });
});
