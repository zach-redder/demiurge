import { z } from "zod";
import { canonFilters, colorPattern, hulls, lookKinds, markers, type CanonFilter, type Hull, type LookKind, type Marker } from "@/lib/map";
import { id, worldDate } from "./schemas";

const keysOf = <K extends string>(o: Record<K, unknown>) => z.enum(Object.keys(o) as [K, ...K[]]);
const FAR = 10_000, n = (min: number, max: number) => z.number().min(min).max(max), name = z.string().trim().min(1).max(120), color = z.string().regex(colorPattern);
export const vec = z.tuple([n(-FAR, FAR), n(-FAR, FAR), n(-FAR, FAR)]);
export const look = z.strictObject({ kind: keysOf<LookKind>(lookKinds), size: n(0.05, 200), color, glow: n(0, 3), rings: z.boolean(), image: id.nullable(), hull: keysOf<Hull>(hulls), density: n(0.1, 3) }).partial();
const orbit = z.strictObject({ radius: n(0, 1000), tilt: n(-180, 180), speed: n(-60, 60), phase: n(0, 1), stretch: n(0, 0.95).optional() });
const state = z.strictObject({ look, hidden: z.boolean(), label: z.string().max(200), at: vec }).partial();
const objectParts = {
  at: vec, parentId: id.nullable(), orbit: orbit.nullable(), look, points: z.array(z.strictObject({ id, at: vec, on: id.optional() })).max(500),
  region: z.strictObject({ draw: z.enum(["cloud", "hull"]), from: z.enum(["members", "shape"]), reach: n(0.1, 500), blobs: z.array(z.strictObject({ id, at: vec, r: n(0.1, 500) })).max(200) }).nullable(),
  styleId: id.nullable(), layers: z.array(id).max(50), viewId: id.nullable(), states: z.record(id, state),
};
const ships = z.discriminatedUnion("show", [z.strictObject({ show: z.enum(["all", "none"]) }), z.strictObject({ show: z.literal("role"), role: z.string().max(200) }), z.strictObject({ show: z.literal("owner"), id }), z.strictObject({ show: z.literal("some"), ids: z.array(id).max(2000) })]);
const layer = z.string().max(80);
export const viewData = z.strictObject({ hiddenLayers: z.array(layer).max(2000), hidden: z.array(id).max(10_000), labels: z.record(id, z.string().max(200)), tint: color.nullable(), ships, canon: keysOf<CanonFilter>(canonFilters).optional(), camera: z.strictObject({ from: vec, to: vec }).nullable().optional() });
export const pathLook = z.strictObject({ color, width: n(0.01, 5), dash: n(0, 50), gap: n(0, 50), glow: n(0, 3), flow: n(-5, 5), marker: keysOf<Marker>(markers) });
const guide = z.strictObject({ id, name, kind: z.enum(["band", "direction", "shell"]), size: n(0, FAR), at: vec, toward: vec, color });
const stop = z.strictObject({ id, at: z.number().finite(), name, caption: z.string().max(1000) });
const ids = z.array(id).min(1).max(5000), position = z.number().int().min(0).max(100_000);

/** Everything the map can ask to change. One request carries one of these. */
export const change = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("object.add"), id, entryId: id, shape: z.enum(["body", "region", "path"]), ...z.strictObject(objectParts).partial().shape }),
  z.strictObject({ op: z.literal("object.save"), id, patch: z.strictObject({ entryId: id, ...objectParts }).partial() }),
  z.strictObject({ op: z.literal("object.remove"), ids }),
  z.strictObject({ op: z.literal("object.restore"), ids }),
  z.strictObject({ op: z.literal("member"), regionId: id, entryId: id, on: z.boolean() }),
  z.strictObject({ op: z.literal("style.put"), id, name, look: pathLook, position: position.optional() }),
  z.strictObject({ op: z.literal("layer.put"), id, name, position: position.optional() }),
  z.strictObject({ op: z.literal("view.put"), id, name, data: viewData, position: position.optional() }),
  z.strictObject({ op: z.enum(["style.remove", "layer.remove", "view.remove", "style.restore", "layer.restore", "view.restore"]), id }),
  z.strictObject({ op: z.literal("settings"), guides: z.array(guide).max(100).optional(), stops: z.array(stop).max(500).optional() }),
  z.strictObject({ op: z.literal("type.look"), typeId: id, look: look.nullable() }),
  z.strictObject({ op: z.literal("call.put"), id, journeyId: id, placeId: id, arrives: worldDate.nullable(), leaves: worldDate.nullable(), note: z.string().max(1000), position }),
  z.strictObject({ op: z.enum(["call.remove", "call.restore"]), id }),
]);
export type Change = z.infer<typeof change>;
