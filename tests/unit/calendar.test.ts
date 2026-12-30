import { describe, expect, it } from "vitest";
import { ageAt, covers, dateAt, formatDate, formatTimes, rangeOf, span, startOf, type FullCalendar } from "@/lib/calendar";

const c: FullCalendar = {
  eras: [{ id: "before", years: 200, countsDown: true, title: "Before the Bell", accent: null }, { id: "first", years: 50, title: "First Era", accent: null }, { id: "now", years: null, title: "Now", accent: null }],
  parts: [{ name: "Thaw", days: 100 }, { name: "Frost", days: 300 }], partName: "Season", dayName: "Day", yearName: "Year",
};
describe("places in history", () => {
  it("follow the order of the eras", () => {
    expect(startOf(c, { era: "before", year: 200 })).toBe(0);
    expect(startOf(c, { era: "before", year: 1 })).toBe(199);
    expect(startOf(c, { era: "first", year: 1 })).toBe(200);
    expect(startOf(c, { era: "now", year: 1 })).toBe(250);
  });
  it("take parts of the year and days into account", () => {
    expect(span(c, { era: "first", year: 1, part: 1 })).toEqual([200.25, 201]);
    expect(span(c, { era: "first", year: 1, part: 0, day: 1 })).toEqual([200, 200.0025]);
    expect(span(c, { era: "first", year: 1, part: 0, day: 900 })![1]).toBeCloseTo(200.25);
  });
  it("read back as the same year", () => {
    for (const d of [{ era: "before", year: 200 }, { era: "before", year: 1 }, { era: "first", year: 50 }, { era: "now", year: 812 }]) expect(dateAt(c, startOf(c, d)!)).toEqual(d);
  });
  it("move when an earlier era's length changes", () => {
    expect(startOf({ ...c, eras: [c.eras[0], { ...c.eras[1], years: 60 }, c.eras[2]] }, { era: "now", year: 1 })).toBe(260);
  });
  it("are unknown when the era is gone, or there is no calendar", () => { expect(startOf(c, { era: "lost", year: 3 })).toBeNull(); expect(dateAt({ eras: [], parts: [] }, 4)).toBeNull(); });
});
describe("ranges", () => {
  it("include the whole last year", () => { const r = rangeOf(c, { from: { era: "first", year: 1 }, to: { era: "first", year: 10 } })!; expect(r).toEqual([200, 210]); expect(covers(r, 209.9)).toBe(true); expect(covers(r, 210)).toBe(false); });
  it("stay open at either end", () => {
    expect(rangeOf(c, { from: { era: "now", year: 1 } })).toEqual([250, Infinity]);
    expect(rangeOf(c, { from: { era: "now", year: 1 } }, true)).toEqual([250, 251]);
    expect(rangeOf(c, { to: { era: "now", year: 1 } })).toEqual([-Infinity, 251]);
    expect(rangeOf(c, {})).toBeNull();
    expect(covers(null, 5)).toBe(true);
  });
});
describe("words", () => {
  it("name the date", () => {
    expect(formatDate(c, { era: "now", year: 4, part: 1, day: 12 })).toBe("Day 12 of Frost, Year 4, Now");
    expect(formatTimes(c, { from: { era: "now", year: 1 }, to: { era: "now", year: 10 } })).toBe("Year 1 to Year 10, Now");
    expect(formatTimes(c, { from: { era: "first", year: 1 }, to: { era: "now", year: 10 } })).toBe("Year 1, First Era to Year 10, Now");
    expect(formatTimes(c, { from: { era: "now", year: 1 } })).toBe("From Year 1, Now");
  });
});
describe("ages", () => {
  it("count whole years, across eras", () => {
    const born = { era: "first", year: 40 };
    expect(ageAt(c, born, startOf(c, { era: "now", year: 5 }))).toBe(15);
    expect(ageAt(c, born, startOf(c, { era: "first", year: 39 }))).toBeNull();
    expect(ageAt(c, undefined, 4)).toBeNull();
  });
  it("wait for the birthday when it's known", () => {
    const born = { era: "first", year: 1, part: 1 };
    expect(ageAt(c, born, startOf(c, { era: "first", year: 2, part: 0 }))).toBe(0);
    expect(ageAt(c, born, startOf(c, { era: "first", year: 2, part: 1 }))).toBe(1);
  });
});
