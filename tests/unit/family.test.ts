import { describe, expect, it } from "vitest";
import { familyTree, kinOf, type Bond } from "@/lib/family";

const parent = (a: string, ...kids: string[]): Bond[] => kids.map((b) => ({ kind: "parent", a, b })), pair = (a: string, b: string): Bond => ({ kind: "partner", a, b });
const at = (t: ReturnType<typeof familyTree>, id: string) => t.people.find((p) => p.id === id)!;
const apart = (t: ReturnType<typeof familyTree>) => { for (const a of t.people) for (const b of t.people) if (a.id < b.id && a.row === b.row) expect(Math.abs(a.x - b.x), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(0.99); };

describe("family trees", () => {
  it("puts parents above children and partners side by side", () => {
    const t = familyTree(["gran", "gramps", "mum", "dad", "me", "sis"], [pair("gran", "gramps"), ...parent("gran", "mum"), ...parent("gramps", "mum"), pair("mum", "dad"), ...parent("mum", "me", "sis"), ...parent("dad", "me", "sis")]);
    expect([at(t, "gran").row, at(t, "mum").row, at(t, "dad").row, at(t, "me").row]).toEqual([0, 1, 1, 2]); expect(Math.abs(at(t, "mum").x - at(t, "dad").x)).toBeCloseTo(1); expect(t.unions.find((u) => u.parents.includes("dad"))?.children.sort()).toEqual(["me", "sis"]); apart(t);
  });
  it("puts someone who marries in on their partner's row, and their own parents just above", () => { const t = familyTree(["a", "b", "c", "d", "p"], [...parent("a", "b"), ...parent("b", "c"), pair("c", "d"), ...parent("p", "d")]); expect(at(t, "d").row).toBe(2); expect(at(t, "p").row).toBe(1); apart(t); });
  it("never loops when someone is said to be their own ancestor", () => { const t = familyTree(["a", "b", "c"], [...parent("a", "b"), ...parent("b", "c"), ...parent("c", "a")]); expect(t.people.map((p) => p.row)).toEqual([0, 1, 2]); });
  it("copes with a marriage across generations, several marriages and a parent who is also a partner", () => { const t = familyTree(["a", "b", "c", "d", "e"], [...parent("a", "b"), pair("a", "c"), pair("a", "d"), pair("c", "b"), pair("a", "b"), ...parent("d", "e")]); expect(at(t, "b").row).toBeGreaterThan(at(t, "a").row); apart(t); });
  it("handles nobody, and one person", () => { expect(familyTree([], [])).toEqual({ people: [], unions: [], rows: 0, width: 0 }); expect(familyTree(["a"], [])).toMatchObject({ rows: 1, width: 1 }); });
  it("lays out twelve generations of 400 people quickly, without overlaps", () => {
    const bonds: Bond[] = [], ids = Array.from({ length: 400 }, (_, i) => `p${i}`); for (let i = 1; i < 400; i++) bonds.push(...parent(`p${Math.floor((i - 1) / 2)}`, `p${i}`));
    const start = performance.now(), t = familyTree(ids, bonds); expect(performance.now() - start).toBeLessThan(1500); expect(t.rows).toBe(9); apart(t);
  });
  it("finds everyone tied to someone, nearest first when there's a limit", () => { const b = [...parent("a", "b"), ...parent("b", "c"), pair("c", "d"), ...parent("x", "y")]; expect([...kinOf(["a"], b)].sort()).toEqual(["a", "b", "c", "d"]); expect([...kinOf(["a"], b, 2)]).toEqual(["a", "b"]); });
});
