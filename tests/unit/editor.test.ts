import { describe, expect, it } from "vitest";
import { costOf, dollars, priceOf } from "@/lib/assistant";
import { findNames, markOf, placeOf } from "@/lib/editor";

describe("where a quote stands", () => {
  it("is found whatever the quotation marks and dashes look like", () => {
    const text = "She said, “It’s late” – and left.";
    expect(text.slice(...placeOf(text, `"It's late" - and`)!)).toBe("“It’s late” – and");
  });
  it("is told apart from the same words elsewhere by what comes before", () => {
    const text = "The door closed. Later the door closed. At dawn the door closed.";
    expect(placeOf(text, "the door closed", "At dawn ")).toEqual([text.lastIndexOf("the door"), text.length - 1]);
  });
  it("is nowhere when the words are gone", () => { expect(placeOf("Nothing here", "gone")).toBeNull(); expect(placeOf("abc", " ")).toBeNull(); });
});

describe("names in a text", () => {
  const pages = [{ id: "a", names: ["Maren Vey", "Maren"] }, { id: "b", names: ["The Long Quiet"] }, { id: "c", names: ["Vey"] }, { id: "d", names: ["dust"] }];
  const found = (t: string) => findNames(t, pages).map((f) => [f.id, f.text]);
  it("are found whole, the longest first", () => expect(found("Then Maren Vey met Maren in The Long Quiet.")).toEqual([["a", "Maren Vey"], ["a", "Maren"], ["b", "The Long Quiet"]]));
  it("leave the possessive out", () => expect(found("Maren Vey’s coat and Maren's hat")).toEqual([["a", "Maren Vey"], ["a", "Maren"]]));
  it("aren't seen inside other words, across sentences or in ordinary words", () => expect(found("Marenville. dust. Maren. Vey")).toEqual([["a", "Maren"], ["c", "Vey"]]));
});

describe("what a request costs", () => {
  it("counts fresh, kept and written words at their own prices", () => {
    expect(costOf("claude-opus-5-6", { input: 1000, output: 1000, cacheRead: 0, cacheWrite: 0 })).toBe(24_000);
    expect(costOf("claude-opus-5-6", { input: 0, output: 0, cacheRead: 10_000, cacheWrite: 1000 })).toBe(7000);
  });
  it("never rounds a small one down to nothing, and knows long ones cost the small model more", () => {
    expect(costOf("claude-haiku-5-5", { input: 1, output: 0, cacheRead: 0, cacheWrite: 0 })).toBe(1);
    expect(priceOf("claude-haiku-5-5", 200_000).in).toBe(0.5);
  });
  it("is said in cents and dollars", () => expect([0, 900, 140_000, 2_500_000].map(dollars)).toEqual(["$0", "under 1¢", "14¢", "$2.50"]));
});
it("marks a text the same way every time, and differently once it changes", () => { expect(markOf("a b")).toBe(markOf("a b")); expect(markOf("a b")).not.toBe(markOf("a c")); });
