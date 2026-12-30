import { covers, rangeOf, startOf, type Calendar, type CalendarEra, type Times } from "./calendar";

/** What the map knows. An entry says what something is; everything here is only where it sits and how it looks. */
export type Vec = [x: number, y: number, z: number];
type Counting = Pick<Calendar, "parts"> & { eras: CalendarEra[] };

export const lookKinds = {
  star: "Star", planet: "World", moon: "Moon", station: "Station", gate: "Gate", ship: "Ship", beacon: "Beacon", marker: "Marker",
  nebula: "Nebula", blackhole: "Black hole", belt: "Asteroid belt", debris: "Debris field", comet: "Comet", swarm: "Particles",
} as const;
export type LookKind = keyof typeof lookKinds;
/** Kinds made of particles, which need room rather than a surface. */
export const cloudKinds: LookKind[] = ["nebula", "belt", "debris", "comet", "swarm"];
export const hulls = { hauler: "Hauler", liner: "Liner", courier: "Courier", shuttle: "Shuttle", warship: "Warship" } as const;
export type Hull = keyof typeof hulls;

/** An accent's name, or a color as #rrggbb. */
export const colorPattern = /^(?:brass|teal|violet|ember|pale|faint|danger|text|#[0-9a-f]{6})$/i;
/** A color is one of the accents, or one the owner mixed. */
export type Look = { kind: LookKind; size: number; color: string; glow: number; rings?: boolean; image?: string | null; hull?: Hull; density?: number };
export const plainLook: Look = { kind: "marker", size: 0.6, color: "faint", glow: 0.4 };

export type Orbit = { radius: number; /** Degrees from level */ tilt: number; /** Turns a minute */ speed: number; /** Where it starts, 0 to 1 */ phase: number; /** 0 is a circle; toward 1, a comet's long loop */ stretch?: number };
export type PathPoint = { id: string; at: Vec; /** Set when the path passes through an object; `at` is where that was last seen. */ on?: string };
export type Blob = { id: string; at: Vec; r: number };
export type RegionShape = { draw: "cloud" | "hull"; from: "members" | "shape"; reach: number; blobs: Blob[] };
/** How an object looks from one of its page's state changes on. */
export type StateLook = { look?: Partial<Look>; hidden?: boolean; label?: string; at?: Vec };
export type Shape = "body" | "region" | "path";

export type MapObject = {
  id: string; entryId: string; shape: Shape; at: Vec; parentId: string | null; orbit: Orbit | null; look: Partial<Look>;
  points: PathPoint[]; region: RegionShape | null; styleId: string | null; layers: string[]; /** Shown only in this view */ viewId: string | null; states: Record<string, StateLook>;
};
export const markers = { none: "Nothing", spark: "A spark", ship: "A ship", creature: "A creature" } as const;
export type Marker = keyof typeof markers;
export type PathLook = { color: string; width: number; /** Length of a dash and the gap after it; no gap draws a solid line */ dash: number; gap: number; glow: number; /** How fast light runs along it; 0 is still */ flow: number; marker: Marker };
export type PathStyle = PathLook & { id: string; name: string };
export const plainPath: PathLook = { color: "pale", width: 0.12, dash: 0, gap: 0, glow: 0.4, flow: 0, marker: "none" };

/** Which ships are out: all, none, or those with one role, one owner, or picked by hand. */
export type ShipFilter = { show: "all" | "none" } | { show: "role"; role: string } | { show: "owner"; id: string } | { show: "some"; ids: string[] };
export const canonFilters = { current: "All but retired", canon: "Only canon", all: "Everything" } as const;
export type CanonFilter = keyof typeof canonFilters;
export const canonShown = (canon: string, f: CanonFilter = "current") => f === "all" || (f === "canon" ? canon === "Canon" : canon !== "Retired");
export type Camera = { from: Vec; to: Vec };
export type ViewData = { hiddenLayers: string[]; hidden: string[]; labels: Record<string, string>; tint: string | null; ships: ShipFilter; /** Which pages count. Retired ones stay out unless asked for */ canon?: CanonFilter; camera?: Camera | null };
export const openView: ViewData = { hiddenLayers: [], hidden: [], labels: {}, tint: null, ships: { show: "all" } };

export type Guide = { id: string; name: string; kind: "band" | "direction" | "shell"; /** Height of a band, reach of a direction or radius of a shell */ size: number; at: Vec; toward: Vec; color: string };
export type Stop = { id: string; at: number; name: string; caption: string };
export type MapSettings = { guides: Guide[]; stops: Stop[] };
export const emptyMap: MapSettings = { guides: [], stops: [] };

export type MapEntry = {
  id: string; title: string; typeId: string; summary: string; accent: string | null; icon: string | null; imageId: string | null; canon: string; times: Times; flagged: boolean;
};

export const typeLayer = (id: string) => `type:${id}`, styleLayer = (id: string) => `style:${id}`, ownLayer = (id: string) => `own:${id}`, JOURNEYS = "journeys", LINES = "lines", GUIDES = "guides", EVENTS = "events";

/** The look an object ends up with: its type's, then its own, then whatever has changed by now. */
export const lookOf = (type: Partial<Look> | null | undefined, own: Partial<Look>, state?: Partial<Look>): Look => ({ ...plainLook, ...type, ...own, ...state });

export type Now = { there: boolean; label: string | null; look: Partial<Look>; at: Vec | null };
const always: Now = { there: true, label: null, look: {}, at: null };
/** What time has done to an object. With no moment chosen, everything that ever was is shown as it began. */
export function nowOf(c: Counting, times: Times, states: Record<string, StateLook>, at: number | null): Now {
  if (at === null) return always;
  if (!covers(rangeOf(c, times), at)) return { ...always, there: false };
  const past = (times.states ?? []).flatMap((s) => { const when = startOf(c, s.at), look = states[s.id]; return look && when !== null && when <= at ? [{ when, look }] : []; }).sort((a, b) => a.when - b.when);
  return past.reduce<Now>((n, { look: s }) => ({ there: s.hidden === undefined ? n.there : !s.hidden, label: s.label ?? n.label, look: { ...n.look, ...s.look }, at: s.at ?? n.at }), always);
}

/** The state change that decides where an object sits by now, if one does. Moving the object then means moving it from that change on. */
export function movedBy(c: Counting, times: Times, states: Record<string, StateLook>, at: number | null): string | null {
  if (at === null) return null;
  return (times.states ?? []).flatMap((s) => { const when = startOf(c, s.at); return states[s.id]?.at && when !== null && when <= at ? [{ id: s.id, when }] : []; }).sort((a, b) => a.when - b.when).at(-1)?.id ?? null;
}

/** Whether the chosen view and layers show an object. Time is a separate question. */
export function inView(o: Pick<MapObject, "id" | "styleId" | "layers" | "viewId">, typeId: string, view: ViewData, viewId: string | null) {
  if (o.viewId && o.viewId !== viewId) return false;
  const off = (layer: string) => view.hiddenLayers.includes(layer);
  if (view.hidden.includes(o.id) || off(typeLayer(typeId)) || (o.styleId && off(styleLayer(o.styleId)))) return false;
  // On several layers, one that shows is enough.
  return !o.layers.length || o.layers.some((l) => !off(ownLayer(l)));
}

export type Ship = { id: string; role: string; ownerIds: string[] };
export function shipShown(s: Ship, f: ShipFilter) {
  switch (f.show) {
    case "all": return true;
    case "none": return false;
    case "role": return s.role === f.role;
    case "owner": return s.ownerIds.includes(f.id);
    case "some": return f.ids.includes(s.id);
  }
}

/** How much an object's name matters when there isn't room for all of them. */
const weight: Record<LookKind, number> = { star: 5, blackhole: 5, planet: 4, nebula: 4, comet: 3, gate: 3, moon: 2, station: 2, belt: 2, beacon: 2, ship: 2, swarm: 2, debris: 1, marker: 1 };
export const importanceOf = (shape: Shape, look: Look) => (shape === "region" ? 9 : shape === "path" ? 1 : weight[look.kind] + Math.min(3, look.size / 2));
/** How far away a name can still be read. */
export const labelReach = (importance: number) => 14 + importance * importance * 5;
