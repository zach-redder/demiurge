import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosaver, readDraft, saveEverything, type SaveStatus } from "@/lib/autosave";
import { docOf, paragraph } from "@/lib/doc";

const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const made: Autosaver[] = [];
function setup(answers: (() => Response | Promise<Response>)[] = []) {
  const held = new Map<string, string>(), sent: { version: number; patch: Record<string, unknown>; links: object }[] = [], statuses: SaveStatus[] = [];
  const store = { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v), removeItem: (k: string) => void held.delete(k) };
  const send = vi.fn(async (_: unknown, init?: RequestInit) => { const body = JSON.parse(String(init?.body)); sent.push(body); return (answers.shift() ?? (() => reply(200, { ok: true, version: body.version + 1 })))(); });
  const saver = new Autosaver({ id: "e", version: 1, store, send: send as unknown as typeof fetch, onStatus: (s) => statuses.push(s) }); made.push(saver);
  return { saver, sent, statuses, store, send, draft: () => readDraft(store, "e") };
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("autosave", () => {
  it("gathers quick changes into one save", async () => {
    const t = setup();
    t.saver.change({ title: "A" }); t.saver.change({ title: "Ab", fields: { x: "1" } }); t.saver.change({ fields: { y: 2 } }, { home: ["m"] });
    await vi.advanceTimersByTimeAsync(700);
    expect(t.sent).toEqual([{ version: 1, patch: { title: "Ab", fields: { x: "1", y: 2 } }, links: { home: ["m"] } }]);
    expect([t.saver.status, t.saver.version, t.saver.unsaved, t.draft()]).toEqual(["saved", 2, false, null]);
  });
  it("reads the text once, when saving", async () => {
    const t = setup(), read = vi.fn(() => docOf(paragraph("hi")));
    for (let i = 0; i < 50; i++) t.saver.bodyChanged(read);
    await vi.advanceTimersByTimeAsync(700);
    expect(read).toHaveBeenCalledTimes(1);
    expect(t.sent[0].patch.body).toEqual(docOf(paragraph("hi")));
  });
  it("never sends two at once, and sends what was typed meanwhile next, with the new version", async () => {
    let finish!: (r: Response) => void;
    const t = setup([() => new Promise((r) => { finish = r; })]);
    t.saver.change({ title: "one" });
    await vi.advanceTimersByTimeAsync(700);
    t.saver.change({ summary: "two" });
    await vi.advanceTimersByTimeAsync(2000);
    expect(t.sent).toHaveLength(1);
    expect(t.draft()).toMatchObject({ version: 1, patch: { title: "one", summary: "two" } });
    finish(reply(200, { version: 2 }));
    await vi.advanceTimersByTimeAsync(1);
    expect(t.sent[1]).toEqual({ version: 2, patch: { summary: "two" }, links: {} });
    expect(t.saver.status).toBe("saved");
  });
  it("keeps everything while offline and saves it when the connection is back", async () => {
    const down = () => { throw new TypeError("network"); }, t = setup([down, down]);
    t.saver.change({ title: "kept" });
    await vi.advanceTimersByTimeAsync(700);
    expect([t.saver.status, t.draft()?.patch]).toEqual(["offline", { title: "kept" }]);
    t.saver.change({ summary: "also" });
    await vi.advanceTimersByTimeAsync(700);
    expect(t.saver.status).toBe("offline");
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.sent.at(-1)!.patch).toEqual({ title: "kept", summary: "also" });
    expect([t.saver.status, t.draft()]).toEqual(["saved", null]);
  });
  it("treats a server error like a lost connection", async () => {
    const t = setup([() => reply(500, {})]);
    t.saver.change({ title: "x" });
    await vi.advanceTimersByTimeAsync(700);
    expect(t.saver.status).toBe("offline");
    await vi.advanceTimersByTimeAsync(5000);
    expect(t.saver.status).toBe("saved");
  });
  it("stops at a conflict, keeps the text, and can save over it", async () => {
    const t = setup([() => reply(409, { ok: false, conflict: true, version: 7 })]);
    t.saver.change({ title: "mine" });
    await vi.advanceTimersByTimeAsync(700);
    t.saver.change({ summary: "more" });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(t.sent).toHaveLength(1);
    expect(t.draft()?.patch).toEqual({ title: "mine", summary: "more" });
    await t.saver.keepMine();
    expect(t.sent[1]).toEqual({ version: 7, patch: { title: "mine", summary: "more" }, links: {} });
    expect([t.saver.version, t.saver.status]).toEqual([8, "saved"]);
  });
  it("keeps the text when the page has gone to the trash, or the save is refused", async () => {
    for (const [code, status] of [[404, "gone"], [400, "refused"]] as const) {
      const t = setup([() => reply(code, {})]);
      t.saver.change({ title: "late" });
      await vi.advanceTimersByTimeAsync(20_000);
      expect([t.saver.status, t.sent.length, t.draft()?.patch]).toEqual([status, 1, { title: "late" }]);
    }
  });
  it("saves on the way out", async () => {
    const t = setup();
    t.saver.change({ title: "last words" });
    t.saver.close();
    expect(t.sent).toHaveLength(1);
    expect(t.send.mock.calls[0][1]).toMatchObject({ keepalive: true });
    expect(t.draft()?.patch).toEqual({ title: "last words" }); // Until the server answers
    await vi.advanceTimersByTimeAsync(1);
    expect(t.draft()).toBeNull();
  });
  it("ignores a damaged kept copy", () => { const t = setup(); t.store.setItem("demiurge-unsaved-e", "{nope"); expect(t.draft()).toBeNull(); });
});

describe("presenting", () => {
  // Earlier tests leave pages that never could be saved, and those count.
  beforeEach(async () => { for (const s of made.splice(0)) s.reset(1); });
  it("never sends or keeps a page the server made unsavable", async () => {
    const t = setup(); t.saver.version = -4; t.saver.change({ title: "x" }); t.saver.bodyChanged(() => docOf(paragraph("x"))); await vi.advanceTimersByTimeAsync(5000); await t.saver.flush();
    expect([t.sent.length, t.saver.unsaved, t.saver.status, t.draft()]).toEqual([0, false, "saved", null]);
  });
  it("starts only once everything typed is saved", async () => {
    const t = setup(); t.saver.change({ title: "Last words" }); const done = saveEverything(); await vi.advanceTimersByTimeAsync(200); expect(await done).toBe(true); expect(t.sent.map((x) => x.patch.title)).toEqual(["Last words"]);
  });
  it("doesn't start while something can't be saved, and keeps it", async () => {
    const t = setup(Array.from({ length: 60 }, () => () => reply(503, {}))); t.saver.change({ title: "Kept" }); const done = saveEverything(); await vi.advanceTimersByTimeAsync(3000); expect(await done).toBe(false); expect(t.draft()?.patch.title).toBe("Kept");
    await vi.advanceTimersByTimeAsync(400_000); expect(t.saver.unsaved).toBe(false);
  });
});
