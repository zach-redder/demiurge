import { beforeEach, describe, expect, it, vi } from "vitest";
import { docOf, paragraph } from "@/lib/doc";
import { childrenOf, treeOf } from "@/lib/work-state";
import { WorkStore } from "@/lib/work-store";
import type { WorkData, WorkPart } from "@/server/world/work";

const part = (id: string, parentId: string | null, position = 0, key = "scene"): WorkPart => ({ id, parentId, position, key, typeId: key, title: id, summary: "", imageId: null, canon: "Draft", accent: null, icon: null, fields: {}, times: {}, work: {}, words: 0, version: 1, flags: 0, links: {} });
const data = (): WorkData => ({ id: "book", pages: [], days: [], picks: [], beats: [], parts: [part("book", null, 0, "piece"), part("one", "book", 0, "chapter"), part("two", "book", 1, "chapter"), part("a", "one", 0), part("b", "one", 1)] });
const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };

/** A small server: it keeps versions, and can be cut off. */
function server(start = data()) {
  const s = { data: start, down: false, log: [] as string[], refuse: "" };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const fetch = async (url: string, init?: RequestInit) => {
    await Promise.resolve(); if (s.down) throw new TypeError("offline");
    const id = url.split("/")[3].split("?")[0], p = s.data.parts.find((x) => x.id === id);
    if (!init?.method) return url.includes("?text") ? (p ? reply({ version: p.version, body: docOf(paragraph(`text of ${id}`)) }) : reply({}, 404)) : reply(s.data);
    const c = JSON.parse(String(init.body));
    if (url.startsWith("/api/work")) { if (s.refuse) return reply({ error: { message: s.refuse } }, 404); s.log.push(c.op); if (c.op === "part.add") s.data = { ...s.data, parts: [...s.data.parts, { ...part(c.id, c.parentId, c.index ?? 9, c.type), title: c.title }] }; return reply({ ok: true }); }
    if (!p) { s.log.push(`lost ${id}`); return reply({}, 404); }
    if (c.version !== p.version) return reply({ version: p.version }, 409);
    p.version++; s.log.push(`save ${id}${c.day ? " day" : ""}`); return reply({ ok: true, version: p.version });
  };
  return Object.assign(s, { fetch });
}
const open = (s: ReturnType<typeof server>, from = structuredClone(s.data)) => { const refused = vi.fn(), w = new WorkStore(from, { fetch: s.fetch, store, wait: (f, ms) => setTimeout(f, ms), typeIdOf: (k) => k, refused, delay: 5 }); return Object.assign(w, { refused }); };
const settled = (w: WorkStore) => vi.waitFor(() => expect(w.status).toBe("saved"));
beforeEach(() => kept.clear());

describe("the tree", () => {
  it("moves parts at once, and never inside themselves", async () => {
    const w = open(server()); w.do({ op: "part.move", id: "a", parentId: "two", index: 0 }); expect(childrenOf(w.state, "two").map((p) => p.id)).toEqual(["a"]);
    w.do({ op: "part.move", id: "two", parentId: "a", index: 0 }); expect(treeOf(w.state, "book").map((p) => p.id)).toEqual(["book", "one", "b", "two", "a"]); await settled(w);
  });
});

describe("saving", () => {
  it("makes a new part before saving what's written in it", async () => {
    const s = server(), w = open(s), id = w.add("scene", "one", { title: "new" }); w.bodyChanged(id, () => docOf(paragraph("hello you"))); await w.flush(); await settled(w);
    expect(s.log).toEqual(["part.add", `save ${id} day`]); expect(w.part(id)!.words).toBe(2); expect(w.state.days[0].words).toBe(2);
  });
  it("saves the newest words before a copy or the trash", async () => {
    const s = server(), w = open(s); w.bodyChanged("a", () => docOf(paragraph("late"))); w.do({ op: "part.copy", id: "a", newId: "c", title: "c" }); w.bodyChanged("b", () => docOf(paragraph("later"))); w.do({ op: "part.remove", id: "b" });
    await vi.waitFor(() => expect(s.log).toContain("part.remove")); expect(s.log.indexOf("save a day")).toBeLessThan(s.log.indexOf("part.copy")); expect(s.log.indexOf("save b day")).toBeLessThan(s.log.indexOf("part.remove"));
  });
  it("keeps everything through a lost connection and a closed tab", async () => {
    const s = server(); s.down = true; const w = open(s), id = w.add("scene", "one", { title: "new" }); w.bodyChanged(id, () => docOf(paragraph("not lost"))); w.save("a", { title: "Renamed" }); void w.flush();
    await vi.waitFor(() => expect(w.status).toBe("offline")); expect(w.unsaved).toBe(true);
    s.down = false; const again = open(s); again.start(); expect(again.part(id)!.title).toBe("new"); expect(again.part("a")!.title).toBe("Renamed"); expect(JSON.stringify(await again.text(id))).toContain("not lost");
    await vi.waitFor(() => expect(s.log).toEqual(expect.arrayContaining(["part.add", `save ${id} day`, "save a"]))); await settled(again); expect(again.unsaved).toBe(false); expect(kept.size).toBe(0);
  });
  it("asks before putting old work over something newer", async () => {
    const s = server(); kept.set("demiurge-unsaved-a", JSON.stringify({ version: 1, at: 1, patch: { title: "Old" }, links: {} })); s.data.parts.find((p) => p.id === "a")!.version = 4;
    const w = open(s); w.start(); expect(w.part("a")!.title).toBe("a"); expect(w.state.kept.a).toBeTruthy(); w.bringBack("a"); expect(w.part("a")!.title).toBe("Old"); await settled(w); expect(s.log).toContain("save a"); expect(w.state.kept).toEqual({});
  });
  it("notices a change made elsewhere, and lets either side win", async () => {
    const s = server(), w = open(s); await w.text("a"); s.data.parts.find((p) => p.id === "a")!.version = 3; w.bodyChanged("a", () => docOf(paragraph("mine"))); await w.flush();
    expect(w.statusOf("a")).toBe("conflict"); expect(w.status).toBe("stopped"); await w.keepMine("a"); await settled(w); expect(s.data.parts.find((p) => p.id === "a")!.version).toBe(4);
    s.data.parts.find((p) => p.id === "a")!.version = 9; w.bodyChanged("a", () => docOf(paragraph("mine too"))); await w.flush(); w.useTheirs("a"); await vi.waitFor(() => expect(w.part("a")!.version).toBe(9)); expect(w.state.rounds.a).toBe(1); expect(JSON.stringify(await w.text("a"))).toContain("text of a");
  });
  it("takes back a change the server refuses, and says why", async () => {
    const s = server(), w = open(s); s.refuse = "Not there."; w.do({ op: "part.move", id: "a", parentId: "two", index: 0 }); await vi.waitFor(() => expect(w.refused).toHaveBeenCalledWith("Not there.")); await vi.waitFor(() => expect(w.part("a")!.parentId).toBe("one"));
  });
  it("doesn't let a slow read undo what's being written", async () => {
    const s = server(), w = open(s); w.save("a", { title: "Mine" }); await w.reload(); expect(w.part("a")!.title).toBe("Mine"); await settled(w);
  });
});
