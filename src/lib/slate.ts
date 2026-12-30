import { compareWhen, whenMiddle, whenRange, type When } from "./release";

export type Slated = { id: string; release: When | null; headliner: boolean; phaseId: string | null };
type Dated<P> = P & { release: When };
export type PhaseLike = { id: string; title: string; accent: string | null; summary: string; opens: When | null; closes: When | null };
export type Panel<P> = { id: string; phaseId: string | null; title: string; accent: string | null; summary: string; range: [number, number]; pieces: Dated<P>[] };

const YEAR = 365.25 * 86_400_000;
export const isDated = <P extends Slated>(p: P): p is Dated<P> => p.release !== null;
/** Release order. Pieces out on the same date keep the order they were made in. */
export const inReleaseOrder = <P extends Slated>(pieces: P[]) => pieces.filter(isDated).sort((a, b) => compareWhen(a.release, b.release));

function rangeFor(pieces: Dated<Slated>[], opens: When | null, closes: When | null): [number, number] | null {
  const starts = [...(opens ? [whenRange(opens)[0]] : []), ...pieces.map((p) => whenRange(p.release)[0])], ends = [...(closes ? [whenRange(closes)[1]] : []), ...pieces.map((p) => whenRange(p.release)[1])];
  if (!starts.length && !ends.length) return null;
  const from = starts.length ? Math.min(...starts) : Math.min(...ends) - YEAR, to = ends.length ? Math.max(...ends) : Math.max(...starts) + YEAR;
  return [from, Math.max(to, from + YEAR / 4)];
}

/** One panel for each phase, in the order they begin. Dated pieces outside every phase get a panel of their own. */
export function byPhase<P extends Slated>(pieces: P[], phases: PhaseLike[], keepEmpty = true): Panel<P>[] {
  const dated = inReleaseOrder(pieces), known = new Set(phases.map((p) => p.id));
  const panels = phases.map((ph) => { const mine = dated.filter((p) => p.phaseId === ph.id); return { id: ph.id, phaseId: ph.id, title: ph.title, accent: ph.accent, summary: ph.summary, range: rangeFor(mine, ph.opens, ph.closes), pieces: mine }; }).filter((p) => keepEmpty || p.pieces.length);
  const loose = dated.filter((p) => !p.phaseId || !known.has(p.phaseId));
  if (loose.length) panels.push({ id: "none", phaseId: null as never, title: phases.length ? "Outside the phases" : "Releases", accent: "faint", summary: "", range: rangeFor(loose, null, null), pieces: loose });
  // A phase nobody has dated yet comes last, on the year after everything else.
  const last = Math.max(...panels.flatMap((p) => (p.range ? [p.range[1]] : [])), -Infinity), from = Number.isFinite(last) ? last : Date.UTC(new Date().getUTCFullYear(), 0);
  return panels.sort((a, b) => (a.range?.[0] ?? Infinity) - (b.range?.[0] ?? Infinity) || 0).map((p) => ({ ...p, range: p.range ?? [from, from + YEAR] }));
}
export function byYear<P extends Slated>(pieces: P[], phases: PhaseLike[]): Panel<P>[] {
  return [...Map.groupBy(inReleaseOrder(pieces), (p) => p.release.slice(0, 4))].map(([year, mine]) => {
    const phase = phases.find((ph) => ph.id === mine[0].phaseId);
    return { id: year, phaseId: null, title: year, accent: phase?.accent ?? null, summary: "", range: whenRange(year), pieces: mine };
  });
}

export type Placed<P> = { piece: P; x: number; side: "above" | "below"; level: 0 | 1 };
export type Line<P> = { width: number; items: Placed<P>[]; timeAt: (x: number) => number; xAt: (t: number) => number };

/**
 * Stands pieces along a line at their dates, alternating above and below. Where they would cover each other they are
 * nudged apart, still in order; if there isn't room, the line grows. `timeAt` undoes the nudging, for dropping a card.
 */
export function layLine<P extends Slated>(pieces: Dated<P>[], [from, to]: [number, number], o: { width: number; card: (p: P) => number; gap: number; step: number }): Line<P> {
  const n = pieces.length, half = (i: number) => o.card(pieces[i]) / 2, times = pieces.map((p) => whenMiddle(p.release));
  const apart = (i: number, x: number[]) => Math.max(i >= 1 ? x[i - 1] + o.step : -Infinity, i >= 2 ? x[i - 2] + half(i - 2) + half(i) + o.gap : -Infinity);
  const edge = Math.max(o.step, ...pieces.map((_, i) => half(i))) + o.gap;
  // The tightest the cards can stand decides whether the line has to grow.
  const tight: number[] = [];
  for (let i = 0; i < n; i++) tight.push(Math.max(edge, apart(i, tight)));
  const width = Math.max(o.width, (tight[n - 1] ?? 0) + edge), inner = width - 2 * edge, x: number[] = [];
  for (let i = 0; i < n; i++) x.push(Math.max(edge + ((times[i] - from) / (to - from)) * inner, apart(i, x)));
  // Pushed past the end: walk back from the edge.
  for (let i = n - 1; i >= 0; i--) x[i] = Math.min(x[i], width - edge, i + 1 < n ? x[i + 1] - o.step : Infinity, i + 2 < n ? x[i + 2] - half(i + 2) - half(i) - o.gap : Infinity);

  const knots = [[edge, from], ...x.map((v, i) => [v, times[i]]), [width - edge, to]].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const along = (v: number, a: 0 | 1, b: 0 | 1) => {
    const scale = a === 0 ? (to - from) / inner : inner / (to - from), first = knots[0], last = knots.at(-1)!;
    if (v <= first[a]) return first[b] + (v - first[a]) * scale;
    if (v >= last[a]) return last[b] + (v - last[a]) * scale;
    const i = knots.findIndex((k) => k[a] > v), p = knots[i - 1], q = knots[i];
    return p[b] + ((v - p[a]) / (q[a] - p[a])) * (q[b] - p[b]);
  };
  return { width, timeAt: (v) => along(v, 0, 1), xAt: (t) => along(t, 1, 0), items: pieces.map((piece, i) => ({ piece, x: x[i], side: i % 2 ? "below" : "above", level: (Math.floor(i / 2) % 2) as 0 | 1 })) };
}

export type SlateFilters = { medium: string[]; series: string[]; character: string[]; place: string[]; stage: string[]; headliners: boolean; retired: boolean };
export const noFilters: SlateFilters = { medium: [], series: [], character: [], place: [], stage: [], headliners: false, retired: false };
export function matches(p: { medium: string; seriesIds: string[]; cast: string[]; settings: string[]; stage: string; headliner: boolean; canon: string }, f: SlateFilters) {
  const any = (want: string[], have: string[]) => !want.length || have.some((h) => want.includes(h));
  return any(f.medium, [p.medium]) && any(f.series, p.seriesIds) && any(f.character, p.cast) && any(f.place, p.settings) && any(f.stage, [p.stage]) && (!f.headliners || p.headliner) && (f.retired || p.canon !== "Retired");
}
/** "Released in year 7": counted from the first release on the slate. */
export const releaseYear = (release: When, all: Slated[]) => { const first = inReleaseOrder(all)[0]; return first ? Number(release.slice(0, 4)) - Number(first.release.slice(0, 4)) + 1 : 1; };
