import { describe, expect, it } from "vitest";
import { lastLines, stoppedAt } from "@/lib/stopped";

describe("where the writing stopped", () => {
  it("is the end of what was typed, at the end or in the middle", () => {
    expect(stoppedAt("One.", "One. Two.")).toBe(9); expect(stoppedAt("One. Three.", "One. Two. Three.")).toBe("One. Two. ".length); expect(stoppedAt("", "Hello")).toBe(5);
  });
  it("is where words were taken out", () => { expect(stoppedAt("One. Two. Three.", "One. Three.")).toBeGreaterThanOrEqual(5); expect(stoppedAt("One. Two.", "")).toBe(0); });
  it("is nothing when nothing changed", () => expect(stoppedAt("Same", "Same")).toBeNull());
  it("doesn't count repeated letters twice", () => expect(stoppedAt("aaa", "aaaa")).toBe(4));
});
describe("the last lines", () => {
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} goes here.`).join(" ");
  it("start at a sentence and end where the writing stopped", () => {
    const x = lastLines(long, null); expect(x.before.startsWith("Sentence")).toBe(true); expect(x.before.endsWith("39 goes here.")).toBe(true); expect(x.before.length).toBeLessThanOrEqual(360); expect(x.after).toBe("");
    const at = long.indexOf(" Sentence number 20"), y = lastLines(long, at); expect(y.before.endsWith("19 goes here.")).toBe(true); expect(y.after.startsWith(" Sentence number 20")).toBe(true); expect(y.after.length).toBeLessThanOrEqual(120);
  });
  it("step over empty lines, a place past the end, and one endless word", () => {
    expect(lastLines("Done.\n\n\n", 8)).toEqual({ before: "Done.", after: "", at: 5 }); expect(lastLines("Short", 900).at).toBe(5); expect(lastLines("x".repeat(2000), null).before.length).toBe(360); expect(lastLines("", null)).toEqual({ before: "", after: "", at: 0 });
  });
});
