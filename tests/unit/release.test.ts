import { describe, expect, it } from "vitest";
import { compareWhen, formatWhen, isOut, isWhen, precisionOf, whenAt, whenMiddle, whenRange } from "@/lib/release";

describe("rough dates", () => {
  it("accept a year, season, month or day and nothing else", () => {
    for (const w of ["2031", "2031-S2", "2031-06", "2031-06-14"]) expect(isWhen(w), w).toBe(true);
    for (const w of ["31", "2031-S5", "2031-13", "2031-02-30", "soon", "", null, 2031]) expect(isWhen(w), String(w)).toBe(false);
  });
  it("read naturally", () => expect(["2031", "2031-S3", "2031-06", "2031-06-04"].map(formatWhen)).toEqual(["2031", "Fall 2031", "June 2031", "4 June 2031"]));
  it("sort by when they could begin, the exact one first", () => expect(["2031-S4", "2031-06", "2031", "2030-12", "2031-06-01", "2031-01"].sort(compareWhen)).toEqual(["2030-12", "2031-01", "2031", "2031-06-01", "2031-06", "2031-S4"]));
  it("survive being placed and read back at the same precision", () => {
    for (const w of ["2031", "2031-S1", "2031-S2", "2031-S3", "2031-S4", "2031-02", "2031-12", "2031-12-31"]) expect(whenAt(whenMiddle(w), precisionOf(w)), w).toBe(w);
  });
  it("cover seasons without gaps from spring on", () => { for (const s of [1, 2, 3]) expect(whenRange(`2031-S${s}`)[1]).toBe(whenRange(`2031-S${s + 1}`)[0]); });
  it("count as out only once all of it has passed", () => { const june = Date.UTC(2031, 5, 15); expect(isOut("2031-05", june)).toBe(true); expect(isOut("2031", june)).toBe(false); expect(isOut(null, june)).toBe(false); });
});
