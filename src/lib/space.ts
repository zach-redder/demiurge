import type { Blob, MapObject, Orbit, PathPoint, Vec } from "./map";

/** Geometry for the map. Plain numbers in, plain numbers out, so it can be tested without a screen. */
export const distance = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** The same dice for the same seed, so a cloud never changes shape between visits. */
export function dice(seed: string | number) {
  let s = typeof seed === "number" ? seed : [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Where an orbit has got to after some seconds, from its center. */
export function orbitAt(o: Orbit, seconds: number): Vec {
  const turn = 2 * Math.PI * (o.phase + (o.speed * seconds) / 60), e = Math.min(0.95, Math.max(0, o.stretch ?? 0)), tilt = (o.tilt * Math.PI) / 180;
  // The center of the loop is one end of it, as with a real comet.
  const x = o.radius * (Math.cos(turn) - e), z = o.radius * Math.sqrt(1 - e * e) * Math.sin(turn);
  return [x * Math.cos(tilt), x * Math.sin(tilt), z];
}
export const orbitLine = (o: Orbit, steps = 96): Vec[] => Array.from({ length: steps + 1 }, (_, i) => orbitAt({ ...o, phase: i / steps, speed: 0 }, 0));

type Placed = Pick<MapObject, "id" | "at" | "parentId" | "orbit">;
/**
 * Works out where everything is. Something with a parent sits relative to it, so it travels along.
 * Parents come first in `order`, and `moves` marks what has to be worked out again every frame.
 */
export function placer(objects: Placed[]) {
  const byId = new Map(objects.map((o) => [o.id, o])), order: Placed[] = [], state = new Map<string, "open" | "done">(), moves = new Set<string>(), at = new Map<string, Vec>(), cut = new Set<string>();
  const visit = (o: Placed) => {
    if (state.get(o.id) === "done") return;
    state.set(o.id, "open");
    const parent = o.parentId ? byId.get(o.parentId) : undefined;
    // Two things orbiting each other can't be placed, so the loop is broken where it closes.
    if (parent) { if (state.get(parent.id) === "open") cut.add(o.id); else visit(parent); }
    if ((o.orbit && o.orbit.speed !== 0) || (parent && !cut.has(o.id) && moves.has(parent.id))) moves.add(o.id);
    state.set(o.id, "done");
    order.push(o);
  };
  objects.forEach(visit);
  const place = (seconds: number, only?: Set<string>, override?: (id: string) => Vec | null) => {
    for (const o of order) {
      if (only && !only.has(o.id)) continue;
      const parent = o.parentId && !cut.has(o.id) ? at.get(o.parentId) : undefined, own = override?.(o.id) ?? o.at;
      let p: Vec = parent ? (o.orbit ? parent : plus(parent, own)) : own;
      if (o.orbit) p = plus(p, orbitAt(o.orbit, seconds));
      at.set(o.id, p);
    }
    return at;
  };
  return { at, moves, order: order.map((o) => o.id), place };
}

/** Samples a smooth curve through every point. `marks` holds the sample each point falls on. */
export function curve(points: Vec[], perSection = 14): { line: Vec[]; marks: number[] } {
  if (points.length < 2) return { line: [...points], marks: points.map(() => 0) };
  // Two points alone would be a ruler line; space bends it a little.
  if (points.length === 2) {
    const [a, b] = points, lift = distance(a, b) * 0.06, n = perSection * 2;
    return { line: Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = mix(a, b, t); return [p[0], p[1] + 4 * lift * t * (1 - t), p[2]] as Vec; }), marks: [0, n] };
  }
  const line: Vec[] = [], marks: number[] = [], beyond = (a: Vec, b: Vec): Vec => mix(a, b, 2);
  const all = [beyond(points[1], points[0]), ...points, beyond(points.at(-2)!, points.at(-1)!)];
  for (let i = 1; i < all.length - 2; i++) {
    const p = all.slice(i - 1, i + 3), t = [0];
    // Spacing by the root of the distance keeps the curve from looping where points crowd together.
    for (let k = 1; k < 4; k++) t.push(t[k - 1] + Math.max(1e-4, Math.sqrt(distance(p[k - 1], p[k]))));
    marks.push(line.length);
    for (let s = 0; s < perSection; s++) {
      const u = t[1] + ((t[2] - t[1]) * s) / perSection, on = (a: Vec, b: Vec, from: number, to: number) => mix(a, b, (u - from) / (to - from));
      const a1 = on(p[0], p[1], t[0], t[1]), a2 = on(p[1], p[2], t[1], t[2]), a3 = on(p[2], p[3], t[2], t[3]);
      line.push(on(on(a1, a2, t[0], t[2]), on(a2, a3, t[1], t[3]), t[1], t[2]));
    }
  }
  marks.push(line.length);
  line.push(points.at(-1)!);
  return { line, marks };
}

export type Measured = { line: Vec[]; /** Distance from the start to each sample */ far: number[]; length: number };
export function measure(line: Vec[]): Measured {
  const far = [0];
  for (let i = 1; i < line.length; i++) far.push(far[i - 1] + distance(line[i - 1], line[i]));
  return { line, far, length: far.at(-1) ?? 0 };
}
/** The place a share of the way along, and the way it faces there. */
export function along(m: Measured, share: number): { at: Vec; facing: Vec } {
  if (m.line.length < 2) return { at: m.line[0] ?? [0, 0, 0], facing: [1, 0, 0] };
  const want = Math.min(1, Math.max(0, share)) * m.length;
  let lo = 0, hi = m.far.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (m.far[mid] <= want) lo = mid; else hi = mid; }
  const a = m.line[lo], b = m.line[hi], gap = m.far[hi] - m.far[lo] || 1;
  return { at: mix(a, b, (want - m.far[lo]) / gap), facing: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] };
}

/** Spheres that fill a region: one around each member, and smaller ones between near neighbours so it reads as one place. */
export function memberBlobs(members: Vec[], reach: number): Omit<Blob, "id">[] {
  const blobs: Omit<Blob, "id">[] = members.map((at) => ({ at, r: reach })), joined = new Set([0]), n = Math.min(members.length, 400);
  // Always joins the nearest one not yet in.
  const near = members.slice(0, n).map((m) => ({ d: distance(m, members[0]), to: 0 }));
  while (joined.size < n) {
    let next = -1;
    for (let i = 0; i < n; i++) if (!joined.has(i) && (next < 0 || near[i].d < near[next].d)) next = i;
    const { d, to } = near[next], fill = Math.min(8, Math.floor(d / Math.max(reach, 0.1)));
    for (let k = 1; k <= fill; k++) blobs.push({ at: mix(members[to], members[next], k / (fill + 1)), r: reach * 0.7 });
    joined.add(next);
    for (let i = 0; i < n; i++) if (!joined.has(i)) { const e = distance(members[i], members[next]); if (e < near[i].d) near[i] = { d: e, to: next }; }
  }
  return blobs;
}
/** Scatters points through spheres, thicker toward each middle. */
export function scatter(blobs: { at: Vec; r: number }[], count: number, seed: string): Float32Array {
  const roll = dice(seed), out = new Float32Array(blobs.length ? count * 3 : 0), total = blobs.reduce((v, b) => v + b.r ** 3, 0);
  for (let i = 0; i < out.length; i += 3) {
    let pick = roll() * total, b = blobs[0];
    for (const x of blobs) { b = x; if ((pick -= x.r ** 3) <= 0) break; }
    const up = roll() * 2 - 1, turn = roll() * 2 * Math.PI, flat = Math.sqrt(1 - up * up), r = b.r * roll() ** 0.6;
    out[i] = b.at[0] + r * flat * Math.cos(turn); out[i + 1] = b.at[1] + r * up; out[i + 2] = b.at[2] + r * flat * Math.sin(turn);
  }
  return out;
}

/* Routes: which drawn paths lead from one place to another */
type Road = { from: string; to: string; line: Vec[]; length: number; pathId: string };
/** Cuts each path into the stretches between the objects it passes through. */
export function roads(paths: { id: string; points: PathPoint[]; line: Vec[]; marks: number[] }[]): Road[] {
  return paths.flatMap((p) => {
    const on = p.points.flatMap((x, i) => (x.on ? [{ id: x.on, mark: p.marks[i] }] : [])), out: Road[] = [];
    for (let i = 1; i < on.length; i++) { const line = p.line.slice(on[i - 1].mark, on[i].mark + 1); if (line.length > 1 && on[i].id !== on[i - 1].id) out.push({ from: on[i - 1].id, to: on[i].id, line, length: measure(line).length, pathId: p.id }); }
    return out;
  });
}
/** The shortest way along drawn paths, or null when none join the two. */
export function routeBetween(net: Road[], from: string, to: string): Vec[] | null {
  if (from === to) return null;
  const doors = new Map<string, { to: string; road: Road; back: boolean }[]>(), put = (k: string, v: { to: string; road: Road; back: boolean }) => (doors.get(k) ?? doors.set(k, []).get(k)!).push(v);
  for (const r of net) { put(r.from, { to: r.to, road: r, back: false }); put(r.to, { to: r.from, road: r, back: true }); }
  const best = new Map<string, number>([[from, 0]]), came = new Map<string, { from: string; road: Road; back: boolean }>(), open = new Set([from]);
  while (open.size) {
    let here = ""; for (const id of open) if (!here || best.get(id)! < best.get(here)!) here = id;
    open.delete(here);
    if (here === to) break;
    for (const d of doors.get(here) ?? []) { const far = best.get(here)! + d.road.length; if (far < (best.get(d.to) ?? Infinity)) { best.set(d.to, far); came.set(d.to, { from: here, road: d.road, back: d.back }); open.add(d.to); } }
  }
  if (!came.has(to)) return null;
  const legs: Vec[][] = [];
  for (let at = to; at !== from;) { const step = came.get(at)!; legs.unshift(step.back ? [...step.road.line].reverse() : step.road.line); at = step.from; }
  return legs.flatMap((l, i) => (i ? l.slice(1) : l));
}
export type { Road };
