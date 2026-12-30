import { describe, expect, it } from "vitest";
import { closeUp } from "@/lib/globe";
import { emptyMap, type MapObject } from "@/lib/map";
import type { MapData } from "@/server/world/map";

const body = (id: string, more: Partial<MapObject> = {}): MapObject => ({ id, entryId: `e-${id}`, shape: "body", at: [0, 0, 0], parentId: null, orbit: null, look: {}, points: [], region: null, styleId: null, layers: [], viewId: null, states: {}, ...more });
const round = (radius: number, stretch?: number) => ({ radius, tilt: 0, speed: 1, phase: 0, ...(stretch ? { stretch } : {}) });
const map = (objects: MapObject[]) => ({ objects, ghosts: [], entries: [], members: {}, settings: { ...emptyMap }, styles: [], layers: [], views: [], ships: [], journeys: [], lines: [], events: [], owners: [], people: [] }) as unknown as MapData;

describe("a close-up of one place", () => {
  const data = map([body("star", { at: [50, 0, 0] }), body("world", { parentId: "star", orbit: round(6) }), body("moon", { parentId: "world", orbit: round(2, 0.5) }), body("city", { parentId: "moon", at: [0, 1, 0] }), body("other", { parentId: "star", orbit: round(9) })]);
  it("keeps the place and what goes round it, however deep, and nothing else", () => expect(closeUp(data, "e-world").data.objects.map((o) => o.id)).toEqual(["world", "moon", "city"]));
  it("holds the place still in the middle, and says how far out things reach", () => { const c = closeUp(data, "e-world"); expect(c.data.objects[0]).toMatchObject({ at: [0, 0, 0], parentId: null, orbit: null }); expect(c.reach).toBe(4); });
  it("copes with a place that isn't on the map, or circles that lead back", () => { expect(closeUp(data, "nobody").data.objects).toEqual([]); expect(closeUp(map([body("a", { parentId: "b" }), body("b", { parentId: "a" })]), "e-a").data.objects.map((o) => o.id)).toEqual(["a", "b"]); });
});
