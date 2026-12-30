import { localDay } from "./autosave";

export type Day = { day: string; words: number };
const at = (day: string) => new Date(`${day}T12:00:00`);
export const addDays = (day: string, by: number) => { const d = at(day); d.setDate(d.getDate() + by); return localDay(d); };
export const daysBetween = (a: string, b: string) => Math.round((at(b).getTime() - at(a).getTime()) / 86_400_000);
/** The last days in a row, with quiet days as zero. */
export function recentDays(days: Day[], today: string, count = 30): Day[] { const by = new Map(days.map((d) => [d.day, d.words])); return Array.from({ length: count }, (_, i) => { const day = addDays(today, i - count + 1); return { day, words: by.get(day) ?? 0 }; }); }
/** Days in a row with more words added than cut. Today only counts once something is written. */
export function streak(days: Day[], today: string) { const by = new Map(days.map((d) => [d.day, d.words])); let n = 0, day = (by.get(today) ?? 0) > 0 ? today : addDays(today, -1); while ((by.get(day) ?? 0) > 0) { n++; day = addDays(day, -1); } return n; }
/** What it takes to finish in time, counting today. Null when there's nothing to work out. */
export function pace({ words, target, deadline, today, wroteToday = 0 }: { words: number; target: number; deadline: string | null; today: string; wroteToday?: number }) {
  if (!target || !deadline || words >= target) return null;
  const left = daysBetween(today, deadline) + 1;
  // What was written today counts toward today, so the number doesn't shrink while it's being met.
  return left <= 0 ? { late: true as const, words: target - words } : { late: false as const, days: left, perDay: Math.ceil((target - words + Math.max(0, wroteToday)) / left) };
}
