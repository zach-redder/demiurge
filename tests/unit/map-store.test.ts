import { describe, expect, it, vi } from "vitest";
import { MapStore } from "@/components/map/store";
import { plainPath } from "@/lib/map";
import { enqueue, newObject } from "@/lib/map-state";
import type { MapData } from "@/server/world/map";
import type { Change } from "@/server/world/map-schemas";

const data = (): MapData => ({ objects: [newObject("a", "A", { at: [1, 1, 1] }), newObject("b", "B", { parentId: "a" })], ghosts: [], entries: [], members: { R: [{ id: "A", direct: true }] }, settings: { guides: [], stops: [] }, styles: [{ id: "s", name: "S", ...plainPath }], layers: [], views: [], ships: [], journeys: [{ id: "j", who: [], calls: [{ id: "c1", placeId: "A", arrives: null, leaves: null, note: "" }] }], lines: [], events: [], owners: [], people: [] });
const kept = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), size: () => m.size }; };
const save = (id: string, x: number): Change => ({ op: "object.save", id, patch: { at: [x, 0, 0] } });
function setup(answers: (number | "down")[] = [], store = kept()) {
  const sent: Change[] = [], refused = vi.fn(); let clock = 0; const waits: (() => void)[] = [];
  const fetch = vi.fn(async (_: string, init?: RequestInit) => {
    if (!init) return { ok: true, status: 200, json: async () => data() };
    const a = answers.shift() ?? 200; if (a === "down") throw new Error("down");
    if (a === 200) sent.push(JSON.parse(String(init.body)) as Change);
    return { ok: a === 200, status: a, json: async () => ({ error: { message: "No." } }) };
  });
  const s = new MapStore(data(), { fetch, store, now: () => clock, wait: (fn) => waits.push(fn), typeLook: () => ({ size: 2 }), refused });
  return { s, sent, refused, store, waits, tick: (ms: number) => { clock += ms; }, settle: () => new Promise((r) => setTimeout(r, 5)) };
}

describe("changes to the map", () => {
  it("show at once and reach the server in order", async () => {
    const { s, sent, settle, store } = setup();
    s.do(save("a", 5)); s.do({ op: "layer.put", id: "l", name: "L" });
    expect(s.state.objects[0].at).toEqual([5, 0, 0]); expect(s.status).toBe("saving");
    await settle(); expect(sent.map((c) => c.op)).toEqual(["object.save", "layer.put"]); expect(s.status).toBe("saved"); expect(store.size()).toBe(0);
  });
  it("can be taken back and made again, whatever they were", () => {
    const all: Change[] = [
      { op: "object.add", id: "n", entryId: "N", shape: "body", at: [0, 0, 0] }, save("a", 9), { op: "object.remove", ids: ["a"] }, { op: "member", regionId: "R", entryId: "A", on: false }, { op: "style.put", id: "s", name: "New", look: plainPath }, { op: "style.remove", id: "s" },
      { op: "view.put", id: "v", name: "V", data: { hiddenLayers: [], hidden: [], labels: {}, tint: null, ships: { show: "all" } } }, { op: "settings", stops: [{ id: "x", at: 1, name: "X", caption: "" }] }, { op: "type.look", typeId: "t", look: { size: 4 } }, { op: "call.put", id: "c1", journeyId: "j", placeId: "B", arrives: null, leaves: null, note: "n", position: 0 }, { op: "call.remove", id: "c1" },
    ];
    for (const c of all) {
      const { s } = setup(), seen = () => { const { gone: _, looks, ghosts: __, ...rest } = s.state; return JSON.stringify({ ...rest, look: looks.t ?? { size: 2 }, objects: [...rest.objects].sort((x, y) => x.id.localeCompare(y.id)) }); }, before = seen();
      s.do(c); const after = seen(); expect(after, c.op).not.toBe(before); s.undo(); expect(seen(), c.op).toBe(before); s.redo(); expect(seen(), c.op).toBe(after);
    }
  });
  it("count as one step when they come quickly to the same thing", () => {
    const { s, tick } = setup(); s.do(save("a", 2)); tick(300); s.do(save("a", 3)); tick(5000); s.do(save("a", 4));
    s.undo(); expect(s.state.objects[0].at[0]).toBe(3); s.undo(); expect(s.state.objects[0].at).toEqual([1, 1, 1]); expect(s.canUndo).toBe(false);
  });
  it("keep trying without a connection, and survive closing the page", async () => {
    const { s, sent, waits, settle, store } = setup(["down", "down"]);
    s.do(save("a", 7)); await settle(); expect(s.status).toBe("offline");
    const next = setup([], store); expect(next.s.state.objects[0].at[0]).toBe(7); next.s.start(); await settle(); expect(next.sent).toHaveLength(1); expect(store.size()).toBe(0);
    waits.shift()!(); await settle(); expect(s.status).toBe("offline"); waits.shift()!(); await settle(); expect(s.status).toBe("saved"); expect(sent).toHaveLength(1);
  });
  it("say so when the server refuses one, and show what it has instead", async () => {
    const { s, refused, settle } = setup([400]); s.do(save("a", 7)); await settle();
    expect(refused).toHaveBeenCalledWith("No."); expect(s.state.objects[0].at).toEqual([1, 1, 1]); expect(s.status).toBe("saved");
  });
  it("stop, keeping everything, when the session has ended", async () => { const { s, settle, store } = setup([401]); s.do(save("a", 7)); await settle(); expect(s.status).toBe("stopped"); expect(store.size()).toBe(1); });
  it("keep a place for what hung on something taken away", () => { const { s } = setup(); s.do({ op: "object.remove", ids: ["a"] }); expect(s.state.ghosts).toMatchObject([{ id: "a", at: [1, 1, 1] }]); s.undo(); expect(s.state.ghosts).toEqual([]); });
});

it("folds repeats into one request, but never touches one on its way", () => {
  expect(enqueue([save("a", 1)], { op: "object.save", id: "a", patch: { orbit: null } })).toEqual([{ op: "object.save", id: "a", patch: { at: [1, 0, 0], orbit: null } }]);
  expect(enqueue([save("a", 1)], save("a", 2), true)).toHaveLength(2);
  expect(enqueue([save("a", 1)], save("b", 2))).toHaveLength(2);
});
