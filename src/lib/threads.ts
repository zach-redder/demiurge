import { ageAt, rangeOf, startOf, type Calendar, type CalendarEra, type Times } from "./calendar";
import { inReleaseOrder, type Slated } from "./slate";
import type { BeatKind } from "./story";

type BeatLike = { kind: BeatKind; pieceId: string };
/** Releases that may pass without a beat before a thread is worth a reminder. */
export const QUIET_AFTER = 5;

export type Warning = { kind: "open" | "quiet"; text: string };
export function warningsFor(beats: BeatLike[], pieces: Slated[]): Warning[] {
  if (beats.some((b) => b.kind === "payoff") || !beats.length) return [];
  const out: Warning[] = [], order = inReleaseOrder(pieces).map((p) => p.id), last = Math.max(-1, ...beats.map((b) => order.indexOf(b.pieceId))), since = order.length - 1 - last;
  if (beats.some((b) => b.kind === "setup")) out.push({ kind: "open", text: "Set up, but never paid off" });
  if (last >= 0 && since >= QUIET_AFTER) out.push({ kind: "quiet", text: `Nothing in the last ${since} releases` });
  return out;
}

export type Knowledge = "revealed" | "hinted" | "hidden";
/** What an audience that has seen `out` knows about one secret. */
export function knowledgeOf(beats: BeatLike[], out: Set<string>): { state: Knowledge; hints: number } {
  const seen = beats.filter((b) => out.has(b.pieceId)), hints = seen.filter((b) => b.kind === "hint").length;
  return { state: seen.some((b) => b.kind === "reveal") ? "revealed" : hints ? "hinted" : "hidden", hints };
}

type Counting = Pick<Calendar, "parts"> & { eras: CalendarEra[] };
type Happening = { title: string; times: Times };
/** Where a piece sits in the world's history: its era, and the last thing that was over before it began. */
export function placementOf(c: Counting, times: Times, events: Happening[]) {
  const start = startOf(c, times.from);
  if (start === null) return null;
  const before = events.flatMap((e) => { const r = rangeOf(c, e.times, true); return r && Number.isFinite(r[1]) && r[1] <= start ? [{ title: e.title, end: r[1] }] : []; }).sort((a, b) => b.end - a.end)[0];
  return { era: times.from!.era, after: before?.title ?? null };
}
/** How old someone is when a piece begins, and when it ends if that differs. */
export function agesIn(c: Counting, person: Times, piece: Times): string | null {
  const at = startOf(c, piece.from), first = ageAt(c, person.from, at);
  const died = rangeOf(c, person)?.[1];
  if (first === null || at === null || (died !== undefined && died <= at)) return null;
  const last = piece.to ? ageAt(c, person.from, startOf(c, piece.to)) : first;
  return last !== null && last > first ? `${first} to ${last}` : String(first);
}
export const inStoryOrder = <T extends { times: Times }>(c: Counting, list: T[]) => list.flatMap((x) => { const at = startOf(c, x.times.from); return at === null ? [] : [{ x, at }]; }).sort((a, b) => a.at - b.at).map((v) => v.x);
