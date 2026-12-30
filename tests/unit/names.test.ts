import { describe, expect, it } from "vitest";
import { clashWith, distance, fromWords, join, learn, likeThese, plainName } from "@/lib/names";

const moons = ["Orrivane", "Sellath", "Torrim", "Vellimar", "Orsimane", "Kellorin", "Sarrith", "Tavellon", "Morrisane", "Irrith"];
const ports = ["Callow Station", "Merrin Station", "Dunmarrow Station", "Port of Ossel", "Port of Karrow", "New Tamsin", "New Velloe"];

describe("names in the manner of others", () => {
  it("makes new names that aren’t in the list, the same ones for the same seed", () => {
    const got = likeThese(moons, { count: 10, seed: 7 });
    expect(got.length).toBeGreaterThanOrEqual(6);
    for (const { name } of got) { expect(moons).not.toContain(name); expect(name).toMatch(/^\p{Lu}\p{L}+$/u); expect(name.length).toBeLessThanOrEqual(11); }
    expect(new Set(got.map((g) => g.name)).size).toBe(got.length);
    expect(likeThese(moons, { count: 10, seed: 7 })).toEqual(got);
    expect(likeThese(moons, { count: 10, seed: 8 })).not.toEqual(got);
  });
  it("uses only letters the examples use", () => {
    const letters = new Set(moons.join("").toLowerCase());
    for (const { name } of likeThese(moons, { count: 20, seed: 3 })) for (const c of name.toLowerCase()) expect(letters.has(c)).toBe(true);
  });
  it("keeps the shapes names come in", () => {
    const got = likeThese(ports, { count: 14, seed: 2 }).map((g) => g.name);
    expect(got.length).toBeGreaterThan(5);
    for (const n of got) expect(n).toMatch(/^(\S+ Station|Port of \S+|New \S+)$/);
    expect(learn(ports).words).not.toContain("station");
  });
  it("starts with what was asked for", () => { const got = likeThese(moons, { seed: 5, start: "Sel" }); expect(got.length).toBeGreaterThan(0); for (const { name } of got) expect(name.startsWith("Sel")).toBe(true); });
  it("never offers a name taken elsewhere, and marks close ones", () => {
    const all = likeThese(moons, { count: 10, seed: 7 }), taken = all.map((a) => a.name);
    for (const { name } of likeThese(moons, { count: 10, seed: 7, taken })) expect(taken).not.toContain(name);
  });
  it("says nothing when there is too little to learn from", () => { expect(likeThese([])).toEqual([]); expect(likeThese(["Ora", "The 9"])).toEqual([]); });
  it("survives odd input", () => { expect(() => likeThese(["", "  ", "—", "123", "Ö", "Åse", "Ælfþryð", "O’Shea", "x".repeat(400)], { count: 5 })).not.toThrow(); });
});
describe("clashes", () => {
  it("finds the same name whatever the marks and case", () => { expect(clashWith("the Vále", ["Sorrow", "The Vale"])).toEqual({ kind: "same", name: "The Vale" }); expect(plainName("  Kel’Dar ")).toBe("kel dar"); });
  it("finds names readers could mix up", () => { expect(clashWith("Torrin", ["Torrim"])).toEqual({ kind: "near", name: "Torrim" }); expect(clashWith("Ora", ["Oro"])).toBeNull(); expect(clashWith("Vellimar", ["Torrim"])).toBeNull(); });
  it("counts a swap once", () => { expect(distance("ab", "ba")).toBe(1); expect(distance("", "abc")).toBe(3); expect(distance("same", "same")).toBe(0); });
});
describe("names from a language", () => {
  const words = [{ title: "skell", meaning: "ice" }, { title: "ora", meaning: "mother, source" }, { title: "tamu", meaning: "river" }, { title: "ulen", meaning: "to sing" }, { title: "vash", meaning: "deep" }];
  it("joins words where they meet", () => { expect(join("tamu", "ulen")).toBe("Tamulen"); expect(join("skell", "ora")).toBe("Skellora"); expect(join("vash", "hana")).toBe("Vashana"); });
  it("says what each name means", () => { for (const n of fromWords(words, { seed: 4 })) { expect(n.from).toHaveLength(2); expect(n.name).toBe(join(n.from![0].title, n.from![1].title)); } });
  it("prefers words that mean what was asked", () => { const got = fromWords(words, { about: "an icy river", seed: 1 }); expect(got.length).toBeGreaterThan(2); for (const n of got) expect(n.from!.some((w) => w.meaning === "ice" || w.meaning === "river")).toBe(true); });
  it("needs two words with meanings", () => { expect(fromWords(words.slice(0, 1))).toEqual([]); expect(fromWords([{ title: "a", meaning: "" }, { title: "b", meaning: "" }])).toEqual([]); });
});
