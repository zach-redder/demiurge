import { span, type Calendar, type CalendarEra, type WorldDate } from "./calendar";

type Counting = Pick<Calendar, "parts"> & { eras: CalendarEra[] };
export type Call = { id: string; placeId: string; arrives: WorldDate | null; leaves: WorldDate | null; note?: string };
/** When a traveller is at each stop, in years since the calendar began. */
export type Leg = { placeId: string; in: number; out: number };

/**
 * Turns dated stops into moments that only go forward. Stops without dates are spaced between those that have them,
 * and several in the same year are spread over that year, because "year 5, year 5" still means one came first.
 */
export function timetable(c: Counting, calls: Call[]): Leg[] {
  const marks: { call: number; end: "in" | "out"; at: number | null; until: number | null }[] = [];
  calls.forEach((s, call) => {
    const a = span(c, s.arrives ?? undefined), b = span(c, s.leaves ?? undefined);
    marks.push({ call, end: "in", at: a?.[0] ?? null, until: a?.[1] ?? null });
    if (b) marks.push({ call, end: "out", at: b[0], until: b[1] });
  });
  const known = marks.filter((m) => m.at !== null);
  if (!known.length) return [];
  // Several marks inside one date share it out between them.
  for (let i = 0; i < known.length;) {
    let j = i + 1;
    while (j < known.length && known[j].at === known[i].at) j++;
    const from = known[i].at!, wide = known[i].until! - from;
    if (j - i > 1) for (let k = i; k < j; k++) known[k].at = from + (wide * (k - i)) / (j - i);
    i = j;
  }
  for (let i = 1; i < known.length; i++) known[i].at = Math.max(known[i].at!, known[i - 1].at!);
  for (let i = 0; i < marks.length;) {
    if (marks[i].at !== null) { i++; continue; }
    let j = i; while (j < marks.length && marks[j].at === null) j++;
    const before = marks[i - 1]?.at, after = marks[j]?.at;
    for (let k = i; k < j; k++) marks[k].at = before != null && after != null ? before + ((after - before) * (k - i + 1)) / (j - i + 1) : (before ?? after)!;
    i = j;
  }
  return calls.map((s, i) => { const mine = marks.filter((m) => m.call === i), arrive = mine[0].at!; return { placeId: s.placeId, in: arrive, out: mine[1]?.at ?? arrive }; });
}

export type Whereabouts = { /** The stop it's at, or the last one it left */ stop: number; /** How far toward the next stop, 0 when standing */ share: number };
/** Null before the journey begins. Afterwards it stays at the last stop. */
export function whereabouts(legs: Leg[], at: number): Whereabouts | null {
  if (!legs.length || at < legs[0].in) return null;
  let stop = 0;
  while (stop + 1 < legs.length && at >= legs[stop + 1].in) stop++;
  const next = legs[stop + 1], here = legs[stop];
  return { stop, share: next && at > here.out && next.in > here.out ? (at - here.out) / (next.in - here.out) : 0 };
}

export type Schedule = { stops: number; /** Days for each leg; the last one repeats when there are too few */ legs: number[]; /** Days between departures */ every: number | null; loop: boolean };
/** Reads "3, 5 and 2 days" as [3, 5, 2]. */
export const daysIn = (text: unknown) => (String(text ?? "").match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
/** Where one ship of a line is on a given day. `leg` runs from stop `from` to stop `to`. */
export function onLine(s: Schedule, ship: number, ships: number, day: number): { from: number; to: number; share: number } | null {
  if (s.stops < 2) return null;
  const long = (i: number) => s.legs[i] ?? s.legs.at(-1) ?? 1, out = Array.from({ length: s.stops - 1 }, (_, i) => ({ from: i, to: i + 1, days: long(i) }));
  const trip = s.loop ? [...out, { from: s.stops - 1, to: 0, days: long(s.stops - 1) }] : [...out, ...out.map((l) => ({ from: l.to, to: l.from, days: l.days })).reverse()];
  const whole = trip.reduce((n, l) => n + l.days, 0), apart = s.every ?? whole / Math.max(1, ships);
  let left = (((day - ship * apart) % whole) + whole) % whole;
  for (const l of trip) { if (left < l.days) return { from: l.from, to: l.to, share: left / l.days }; left -= l.days; }
  return { from: trip[0].from, to: trip[0].to, share: 0 };
}
export const daysInYear = (c: Pick<Calendar, "parts">) => c.parts.reduce((n, p) => n + p.days, 0) || 360;
