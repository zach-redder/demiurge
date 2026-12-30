import { BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, OctahedronGeometry, SphereGeometry, TorusGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Hull, Look, LookKind, Vec } from "@/lib/map";
import { dice } from "@/lib/space";

/** Everything is about one unit across and faces along +x. */
type Piece = { of: BufferGeometry; at?: Vec; turn?: Vec; scale?: Vec };
function build(...pieces: Piece[]) {
  const parts = pieces.map(({ of, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }) => {
    const g = of.index ? of.toNonIndexed() : of;
    g.scale(...scale); g.rotateX(turn[0]); g.rotateY(turn[1]); g.rotateZ(turn[2]); g.translate(...at);
    return g;
  });
  const g = mergeGeometries(parts)!;
  g.computeVertexNormals(); // Flat faces, so small shapes still read as built things
  return g;
}
const Q = Math.PI / 2, tube = (r: number, long: number, sides = 8) => new CylinderGeometry(r, r, long, sides), box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z);

const ships: Record<Hull, () => BufferGeometry> = {
  hauler: () => build({ of: tube(0.05, 1.5, 6), turn: [0, 0, Q] }, { of: box(0.3, 0.26, 0.3), at: [0.85, 0, 0] }, ...[-0.45, -0.05, 0.35].flatMap((x): Piece[] => [{ of: box(0.34, 0.22, 0.2), at: [x, 0, 0.2] }, { of: box(0.34, 0.22, 0.2), at: [x, 0, -0.2] }]), { of: tube(0.13, 0.26, 8), at: [-0.85, 0.12, 0], turn: [0, 0, Q] }, { of: tube(0.13, 0.26, 8), at: [-0.85, -0.12, 0], turn: [0, 0, Q] }),
  liner: () => build({ of: new CapsuleGeometry(0.22, 1.3, 4, 10), turn: [0, 0, Q], scale: [1, 1, 0.8] }, { of: box(0.7, 0.12, 0.22), at: [0.05, 0.24, 0] }, { of: new TorusGeometry(0.36, 0.035, 5, 20), at: [-0.25, 0, 0], turn: [0, Q, 0] }, { of: new ConeGeometry(0.16, 0.3, 8), at: [-0.98, 0, 0], turn: [0, 0, -Q] }),
  courier: () => build({ of: new ConeGeometry(0.15, 1.3, 6), at: [0.3, 0, 0], turn: [0, 0, -Q] }, { of: box(0.45, 0.03, 0.9), at: [-0.35, 0, 0], turn: [0, 0, 0] }, { of: tube(0.08, 0.5, 6), at: [-0.5, 0, 0.34], turn: [0, 0, Q] }, { of: tube(0.08, 0.5, 6), at: [-0.5, 0, -0.34], turn: [0, 0, Q] }),
  shuttle: () => build({ of: new CapsuleGeometry(0.26, 0.4, 3, 8), turn: [0, 0, Q] }, { of: box(0.3, 0.05, 0.86), at: [-0.12, -0.12, 0] }, { of: tube(0.09, 0.2, 6), at: [-0.5, 0.05, 0], turn: [0, 0, Q] }),
  warship: () => build({ of: new ConeGeometry(0.3, 1.5, 4), at: [0.15, 0, 0], turn: [0, 0, -Q], scale: [0.55, 1, 1.2] }, { of: box(0.34, 0.24, 0.16), at: [-0.35, 0.2, 0] }, { of: box(0.5, 0.05, 0.96), at: [-0.45, 0, 0] }, ...[-0.24, 0, 0.24].map((z): Piece => ({ of: tube(0.08, 0.2, 6), at: [-0.72, 0, z], turn: [0, 0, Q] }))),
};
const flatRing = (inner: number, outer: number) => {
  const n = 96, at: number[] = [], uv: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; for (const k of [0, 1]) { const r = k ? outer : inner; at.push(r * Math.cos(a), 0, r * Math.sin(a)); uv.push(k, i / n); } if (i < n) { const v = i * 2; index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(at, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); return g;
};

export type MeshName = "sphere" | "small" | "station" | "gate" | "marker" | "creature" | "ring" | Hull;
export const meshes: Record<MeshName, () => BufferGeometry> = {
  sphere: () => new SphereGeometry(0.5, 32, 20), small: () => new SphereGeometry(0.5, 16, 10), marker: () => new OctahedronGeometry(0.4), ring: () => flatRing(0.68, 1.15), ...ships,
  station: () => build({ of: new TorusGeometry(0.42, 0.05, 6, 28), turn: [Q, 0, 0] }, { of: tube(0.1, 0.9, 8) }, { of: tube(0.18, 0.16, 10) }, { of: box(0.8, 0.03, 0.04) }, { of: box(0.04, 0.03, 0.8) }, { of: new OctahedronGeometry(0.09), at: [0, 0.5, 0] }),
  gate: () => build({ of: new TorusGeometry(0.5, 0.055, 8, 44, Math.PI * 1.72), turn: [0, 0, -Math.PI * 1.36] }, { of: new OctahedronGeometry(0.1), at: [0, -0.5, 0] }, { of: new TorusGeometry(0.4, 0.014, 5, 40, Math.PI * 1.6), turn: [0, 0, -Math.PI * 1.3] }),
  creature: () => build({ of: new SphereGeometry(0.5, 14, 10), scale: [1.3, 0.42, 0.46] }, { of: new ConeGeometry(0.17, 0.7, 6), at: [-0.8, 0.02, 0], turn: [0, 0, -Q] }, { of: new ConeGeometry(0.16, 0.6, 4), at: [-1.12, 0.05, 0], turn: [Q, 0, 0], scale: [1, 1.5, 0.3] }, { of: box(0.22, 0.03, 0.9), at: [0.18, -0.12, 0] }),
};
export const meshFor = (l: Look): MeshName | null => {
  const of: Partial<Record<LookKind, MeshName>> = { star: "sphere", planet: "sphere", moon: "small", blackhole: "sphere", station: "station", gate: "gate", ship: l.hull ?? "hauler", beacon: "small", marker: "marker" };
  return of[l.kind] ?? null;
};
/** Which way each kind needs its glow: some are light, others only catch it. */
export const glowOf = (l: Look) => ({ size: l.size * ({ star: 5, blackhole: 4.6, beacon: 7, comet: 2.4, gate: 2.6 } as Partial<Record<LookKind, number>>)[l.kind]! || l.size * 2.6, alpha: Math.min(1, l.glow * ({ star: 0.75, beacon: 0.85, comet: 0.8, gate: 0.4 } as Partial<Record<LookKind, number>>)[l.kind]! || l.glow * 0.32) });

export type Cloud = { at: Float32Array; size: Float32Array; tone: Float32Array };
/** The particles of a nebula, belt, field, comet or swarm, around its middle. */
export function cloudFor(l: Look, seed: string): Cloud {
  const roll = dice(seed), bell = () => (roll() + roll() + roll() - 1.5) / 1.5, r = l.size, many = l.density ?? 1, at: number[] = [], size: number[] = [], tone: number[] = [];
  const add = (x: number, y: number, z: number, s: number, t: number) => { at.push(x, y, z); size.push(s); tone.push(t); };
  if (l.kind === "nebula") {
    const lumps = Array.from({ length: 6 }, () => [bell() * r * 0.7, bell() * r * 0.36, bell() * r * 0.7, r * (0.25 + roll() * 0.35)]);
    for (let i = 0; i < 260 * many; i++) { const [x, y, z, s] = lumps[i % 6]; add(x + bell() * s, y + bell() * s * 0.7, z + bell() * s, r * (0.24 + roll() * 0.4), 0.05 + roll() * 0.07); }
    for (let i = 0; i < 160 * many; i++) { const [x, y, z, s] = lumps[i % 6]; add(x + bell() * s * 1.3, y + bell() * s, z + bell() * s * 1.3, r * 0.02 + 0.02, 0.5 + roll() * 0.5); }
  } else if (l.kind === "belt") for (let i = 0; i < 900 * many; i++) { const a = roll() * 6.2832, d = r * (0.86 + bell() * 0.14); add(Math.cos(a) * d, bell() * r * 0.03, Math.sin(a) * d, 0.03 + roll() ** 4 * 0.16, 0.35 + roll() * 0.6); }
  else if (l.kind === "debris") for (let i = 0; i < 320 * many; i++) add(bell() * r, bell() * r * 0.5, bell() * r * 0.8, 0.04 + roll() ** 5 * 0.34, 0.3 + roll() * 0.7);
  else if (l.kind === "comet") { add(0, 0, 0, r * 1.4, 1); for (let i = 0; i < 260 * many; i++) { const t = roll() ** 1.6, w = t * r * 1.1; add(-t * r * 9, bell() * w, bell() * w, r * (0.18 + (1 - t) * 0.6), 0.34 * (1 - t) ** 1.4 + 0.02); } }
  else for (let i = 0; i < 240 * many; i++) { const u = roll() * 2 - 1, a = roll() * 6.2832, d = r * roll() ** 0.5 * 0.5, f = Math.sqrt(1 - u * u); add(d * f * Math.cos(a), d * u, d * f * Math.sin(a), 0.03 + roll() ** 3 * 0.18 * Math.min(3, r), 0.4 + roll() * 0.6); }
  return { at: new Float32Array(at), size: new Float32Array(size), tone: new Float32Array(tone) };
}
