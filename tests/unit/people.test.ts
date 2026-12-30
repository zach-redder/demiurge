import { describe, expect, it } from "vitest";
import { emptyCalendar, type FullCalendar } from "@/lib/calendar";
import { lifeAt, reign, ringOf, tieAt, yearsOf } from "@/lib/people";

const c: FullCalendar = { ...emptyCalendar, eras: [{ id: "a", years: 100, title: "Early", accent: null }, { id: "b", years: null, title: "Late", accent: null }] };
const y = (year: number, era = "a") => ({ era, year }), tie = (starts: number | null, ends: number | null) => ({ starts: starts === null ? null : y(starts), ends: ends === null ? null : y(ends) });

describe("people in a given year", () => {
  it("knows who was born yet and who had died", () => {
    const p = { times: { from: y(10), to: y(60) } };
    expect([5, 9, 30, 59.5, 60].map((at) => lifeAt(c, p, at))).toEqual(["unborn", "alive", "alive", "alive", "dead"]);
    expect(lifeAt(c, { times: {} }, 5)).toBe("alive"); expect(lifeAt(c, undefined, 5)).toBe("alive");
  });
  it("without a year, shows everyone and says who has died", () => { expect(lifeAt(c, { times: { from: y(10) } }, null)).toBe("alive"); expect(lifeAt(c, { times: { to: y(60) } }, null)).toBe("dead"); });
  it("follows marriages and titles that begin and end", () => { expect([5, 25, 50].map((at) => tieAt(c, tie(20, 40), at))).toEqual(["ahead", "on", "over"]); expect(tieAt(c, tie(null, null), 5)).toBe("on"); expect(tieAt(c, tie(20, null), null)).toBe("on"); });
  it("puts those who led in order, across eras, with undated ones last", () => {
    const list = [{ id: "none", ...tie(null, null) }, { id: "late", starts: y(2, "b"), ends: null }, { id: "first", ...tie(5, 20) }, { id: "ended", ...tie(null, 30) }];
    expect(reign(c, list).map((r) => r.id)).toEqual(["first", "ended", "late", "none"]);
  });
  it("offers only the years that matter", () => { expect(yearsOf(c, [{ times: { from: y(11), to: y(60) } }], [tie(5, null)])).toEqual([4, 64]); expect(yearsOf(c, [{ times: {} }], [])).toBeNull(); expect(yearsOf({ ...c, eras: [c.eras[0]] }, [{ times: { from: y(98) } }], [])).toEqual([97, 99]); });
  it("spaces people round a circle without two in one place", () => { for (const n of [1, 2, 3, 8, 12]) { const r = ringOf(n); expect(new Set(r.map((p) => p.map((v) => v.toFixed(3)).join())).size).toBe(n); expect(r.flat().every((v) => v >= 0 && v <= 1)).toBe(true); } });
});
