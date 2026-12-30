/** Time inside the world. A date is kept as the owner wrote it; its place in history is worked out from the calendar. */
export type WorldDate = { era: string; year: number; part?: number; day?: number };
export type StateChange = { id: string; at: WorldDate; label: string; note?: string };
export type Times = { from?: WorldDate; to?: WorldDate; states?: StateChange[] };

/** `years` is how long an era lasts; the last may be open. An era that counts down runs from its highest year to 1. */
export type CalendarEra = { id: string; years: number | null; countsDown?: boolean };
export type Calendar = { eras: CalendarEra[]; parts: { name: string; days: number }[]; partName: string; dayName: string; yearName: string };
export type Era = CalendarEra & { title: string; accent: string | null };
/** The calendar with its eras named, as screens use it. */
export type FullCalendar = Omit<Calendar, "eras"> & { eras: Era[] };

export const emptyCalendar: Calendar = {
  eras: [], partName: "Season", dayName: "Day", yearName: "Year",
  parts: ["Spring", "Summer", "Autumn", "Winter"].map((name) => ({ name, days: 90 })),
};
/** Stands in for an open era that something else follows. */
const OPEN = 100;

type Counting = Pick<Calendar, "parts"> & { eras: CalendarEra[] };
const lengthOf = (e: CalendarEra) => e.years ?? OPEN;
export const eraStart = (c: Counting, id: string) => { let at = 0; for (const e of c.eras) { if (e.id === id) return at; at += lengthOf(e); } return null; };
const daysInYear = (c: Counting) => c.parts.reduce((n, p) => n + p.days, 0);

/** How far into its year a date falls, and how much of the year it covers. */
function within(c: Counting, d: WorldDate): [number, number] {
  const part = d.part === undefined ? undefined : c.parts[d.part], total = daysInYear(c);
  if (!part || !total) return [0, 1];
  const before = c.parts.slice(0, d.part).reduce((n, p) => n + p.days, 0);
  return d.day === undefined ? [before / total, part.days / total] : [(before + Math.min(Math.max(d.day, 1), part.days) - 1) / total, 1 / total];
}

/** A date's span in years since the calendar began, or null when its era is gone from the calendar. */
export function span(c: Counting, d: WorldDate | undefined): [start: number, end: number] | null {
  if (!d) return null;
  const era = c.eras.find((e) => e.id === d.era), start = eraStart(c, d.era);
  if (!era || start === null) return null;
  const [into, long] = within(c, d), year = era.countsDown ? lengthOf(era) - d.year : d.year - 1;
  return [start + year + into, start + year + into + long];
}
export const startOf = (c: Counting, d?: WorldDate) => span(c, d)?.[0] ?? null;

/** From the start of `from` to the end of `to`. With no `to`, something that began goes on, unless it only happened once. */
export function rangeOf(c: Counting, t: Times | null | undefined, once = false): [number, number] | null {
  const from = span(c, t?.from), to = span(c, t?.to);
  if (!from && !to) return null;
  if (!from) return [-Infinity, to![1]];
  return [from[0], to ? Math.max(to[1], from[1]) : once ? from[1] : Infinity];
}
export const covers = (r: [number, number] | null, at: number) => !r || (at >= r[0] && at < r[1]);

/** Which year of which era a point in history falls in. */
export function dateAt(c: Counting, at: number): WorldDate | null {
  let start = 0;
  for (const [i, e] of c.eras.entries()) {
    const end = start + lengthOf(e), last = i === c.eras.length - 1;
    if (at < end || last) {
      const into = Math.max(0, Math.floor(at - start + 1e-9));
      return { era: e.id, year: e.countsDown ? Math.max(1, lengthOf(e) - into) : into + 1 };
    }
    start = end;
  }
  return null;
}
export const eraAt = (c: Counting, at: number) => dateAt(c, at)?.era ?? null;

export function formatDate(c: FullCalendar, d: WorldDate | undefined, short = false): string {
  if (!d) return "";
  const era = c.eras.find((e) => e.id === d.era), part = d.part === undefined ? undefined : c.parts[d.part];
  const day = part && d.day !== undefined ? `${c.dayName} ${d.day} of ${part.name}` : part?.name;
  return [day, `${c.yearName} ${d.year}`, short ? "" : era?.title ?? "a removed era"].filter(Boolean).join(", ");
}
export function formatTimes(c: FullCalendar, t: Pick<Times, "from" | "to"> | null | undefined): string {
  if (!t?.from && !t?.to) return "";
  if (!t.to) return `From ${formatDate(c, t.from)}`;
  if (!t.from) return `Until ${formatDate(c, t.to)}`;
  const from = formatDate(c, t.from), to = formatDate(c, t.to);
  return from === to ? from : `${formatDate(c, t.from, t.from.era === t.to.era)} to ${to}`;
}

/** Whole years lived by a point in history. Null before birth, or when either date is missing. */
export function ageAt(c: Counting, born: WorldDate | undefined, at: number | null) {
  const start = startOf(c, born);
  if (start === null || at === null || !Number.isFinite(at)) return null;
  // Knowing only the years, count whole calendar years
  const age = born!.part === undefined ? Math.floor(at + 1e-9) - Math.floor(start + 1e-9) : Math.floor(at - start + 1e-9);
  return age < 0 ? null : age;
}
export const hasTimes = (t: Times | null | undefined) => Boolean(t && (t.from || t.to || t.states?.length));
