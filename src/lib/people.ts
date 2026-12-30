import { covers, dateAt, eraStart, rangeOf, span, type FullCalendar, type Times, type WorldDate } from "./calendar";

export type Person = { id: string; title: string; times: Times };
/** A tie between two people, or a title someone held, as it stands in the links table. */
export type Tie = { id: string; a: string; b: string; key: string | null; /** Read from a to b */ name: string; inverse: string; note: string; starts: WorldDate | null; ends: WorldDate | null };
export type Life = "unborn" | "alive" | "dead";

const when = (t: Pick<Tie, "starts" | "ends">): Times => ({ from: t.starts ?? undefined, to: t.ends ?? undefined });
/** Whether someone was there in a year. With no year chosen, a life that has ended counts as ended. */
export function lifeAt(c: FullCalendar, p: Pick<Person, "times"> | undefined, at: number | null): Life {
  if (at === null) return p?.times.to ? "dead" : "alive";
  const r = rangeOf(c, p?.times);
  return !r ? "alive" : at < r[0] ? "unborn" : at >= r[1] ? "dead" : "alive";
}
/** Whether a tie had begun by a year, and whether it was over. Being someone's child begins at birth and never ends. */
export function tieAt(c: FullCalendar, t: Pick<Tie, "starts" | "ends">, at: number | null): "ahead" | "on" | "over" {
  if (at === null) return t.ends ? "over" : "on";
  const r = rangeOf(c, when(t));
  return !r || covers(r, at) ? "on" : at < r[0] ? "ahead" : "over";
}
/** Who held a title, earliest first; undated ones last. */
export function reign<T extends Pick<Tie, "starts" | "ends">>(c: FullCalendar, list: T[]): T[] {
  const start = (t: T) => span(c, t.starts ?? undefined)?.[0] ?? span(c, t.ends ?? undefined)?.[0] ?? Infinity;
  return list.map((t, i) => ({ t, i, at: start(t) })).sort((x, y) => (x.at === y.at ? x.i - y.i : x.at - y.at)).map((x) => x.t);
}
/** The first and last years worth sliding between, or null when nothing here is dated. */
export function yearsOf(c: FullCalendar, people: Pick<Person, "times">[], ties: Pick<Tie, "starts" | "ends">[]): [number, number] | null {
  const at = [...people.map((p) => p.times), ...ties.map(when)].flatMap((t) => [t.from, t.to].flatMap((d) => span(c, d)?.[0] ?? []));
  if (!at.length) return null;
  const last = c.eras.at(-1)!, end = last.years === null ? Infinity : eraStart(c, last.id)! + last.years - 1, from = Math.floor(Math.min(...at));
  return [from, Math.max(from + 1, Math.min(end, Math.ceil(Math.max(...at)) + 5))];
}
export const yearAt = (c: FullCalendar, at: number) => dateAt(c, at) ?? undefined;

/** Where people go around one person: evenly, starting at the top, on an oval that suits the space. Shares of the width and height. */
export const ringOf = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2 + (n % 2 ? 0 : Math.PI / n); return [0.5 + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.4]; });
