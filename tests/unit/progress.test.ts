import { describe, expect, it } from "vitest";
import { addDays, pace, recentDays, streak } from "@/lib/progress";
const days = [{ day: "2026-03-07", words: 200 }, { day: "2026-03-08", words: 300 }, { day: "2026-03-09", words: 50 }];
describe("writing progress", () => {
  it("counts days across a clock change and a month's end", () => { expect(addDays("2026-03-08", 1)).toBe("2026-03-09"); expect(addDays("2026-02-28", 1)).toBe("2026-03-01"); expect(recentDays(days, "2026-03-10", 3).map((d) => d.words)).toEqual([300, 50, 0]); });
  it("keeps a streak until a day is really missed", () => { expect(streak(days, "2026-03-10")).toBe(3); expect(streak(days, "2026-03-11")).toBe(0); expect(streak([...days, { day: "2026-03-10", words: -20 }], "2026-03-10")).toBe(3); });
  it("says what each day needs, and doesn't move while today's part is written", () => {
    const o = { target: 1000, deadline: "2026-03-10", today: "2026-03-09" }; expect(pace({ ...o, words: 400 })).toEqual({ late: false, days: 2, perDay: 300 }); expect(pace({ ...o, words: 600, wroteToday: 200 })).toMatchObject({ perDay: 300 });
    expect(pace({ ...o, words: 400, today: "2026-03-11" })).toEqual({ late: true, words: 600 }); expect(pace({ ...o, words: 1000 })).toBeNull();
  });
});
