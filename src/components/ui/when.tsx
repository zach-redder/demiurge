"use client";

const units: [Intl.RelativeTimeFormatUnit, number][] = [["year", 31_536_000], ["month", 2_592_000], ["week", 604_800], ["day", 86_400], ["hour", 3600], ["minute", 60]];
export function ago(date: Date, now = Date.now()) {
  const s = (date.getTime() - now) / 1000, [unit, size] = units.find(([, n]) => Math.abs(s) >= n) ?? ["minute", 60];
  return Math.abs(s) < 60 ? "just now" : new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(s / size), unit);
}
/** A moment, in the reader's own time zone. The server doesn't know the zone, so the browser may correct it. */
export function When({ date, exact }: { date: Date; exact?: boolean }) {
  const full = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
  return <time dateTime={date.toISOString()} title={full} suppressHydrationWarning>{exact ? full : ago(date)}</time>;
}
