import type { SaveState } from "@/components/ui/feedback";
import type { Look, MapEntry } from "@/lib/map";
import { apply, enqueue, stateOf, subjectOf, undoOf, writesLinks, type MapState } from "@/lib/map-state";
import type { MapData } from "@/server/world/map";
import type { Change } from "@/server/world/map-schemas";

type Step = { does: Change[]; undoes: Change[]; subject: string | null; at: number };
type Reply = { ok: boolean; status: number; json: () => Promise<unknown> };
type Tools = { fetch: (url: string, init?: RequestInit) => Promise<Reply>; store: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null; now: () => number; wait: (fn: () => void, ms: number) => unknown; typeLook: (id: string) => Partial<Look> | null; refused: (message: string) => void; readOnly?: boolean };
const KEPT = "demiurge:map-changes", TOGETHER = 1200, RETRY = [1000, 3000, 8000, 20_000];

/** Holds the map, shows every change at once, and sends them one after another until the server has them all. */
export class MapStore {
  state: MapState; status: SaveState = "saved"; canUndo = false; canRedo = false;
  private queue: Change[] = []; private sending = false; private tries = 0; private past: Step[] = []; private future: Step[] = []; private heard = new Set<() => void>(); private stale = false; private version = 0; private again: unknown = null;
  constructor(data: MapData, private tools: Tools) {
    this.state = stateOf(data);
    // Changes that never reached the server last time are made again.
    try { const kept = JSON.parse(tools.store?.getItem(KEPT) ?? "[]") as Change[]; if (Array.isArray(kept) && kept.length) { this.queue = kept; for (const c of kept) this.state = apply(this.state, c); this.stale = true; } } catch { tools.store?.removeItem(KEPT); }
  }
  /** Sends anything left from last time. Called once the page is showing. */
  start() { if (this.queue.length) void this.send(); else if (this.version) void this.reload(); this.version++; }
  subscribe = (fn: () => void) => { this.heard.add(fn); return () => { this.heard.delete(fn); }; };
  snapshot = () => this.state;
  private tell() { this.canUndo = this.past.length > 0; this.canRedo = this.future.length > 0; this.state = { ...this.state }; this.heard.forEach((f) => f()); }

  /** Makes changes that belong together, so undo takes them back together. */
  do(...changes: Change[]) {
    if (this.tools.readOnly) return this.tools.refused("You’re presenting, so nothing can be changed.");
    const undoes: Change[] = [];
    for (const c of changes) { const back = undoOf(this.state, c, this.tools.typeLook); if (back) undoes.unshift(back); this.state = apply(this.state, c); }
    const subject = changes.length === 1 ? subjectOf(changes[0]) : null, last = this.past.at(-1), now = this.tools.now();
    if (subject && last?.subject === subject && now - last.at < TOGETHER) { last.does = changes; last.at = now; } else this.past = [...this.past.slice(-199), { does: changes, undoes, subject, at: now }];
    this.future = []; this.put(changes);
  }
  undo() { const step = this.past.pop(); if (step) { this.future.push(step); this.replay(step.undoes); } }
  redo() { const step = this.future.pop(); if (step) { this.past.push({ ...step, subject: null }); this.replay(step.does); } }
  private replay(changes: Change[]) { for (const c of changes) this.state = apply(this.state, c); this.put(changes); }
  /** A page made or found just now, which the server will describe fully on the next read. */
  know(e: Pick<MapEntry, "id" | "title" | "typeId"> & Partial<MapEntry>) { if (!this.state.entries.some((x) => x.id === e.id)) this.state = { ...this.state, entries: [...this.state.entries, { summary: "", accent: null, icon: null, imageId: null, canon: "Brainstorm", times: {}, flagged: false, ...e }] }; }

  private put(changes: Change[]) {
    for (const c of changes) { this.queue = enqueue(this.queue, c, this.sending); if (writesLinks(c)) this.stale = true; }
    this.keep(); if (this.status === "saved") this.status = "saving"; this.tell(); void this.send();
  }
  private keep() { try { if (this.queue.length) this.tools.store?.setItem(KEPT, JSON.stringify(this.queue)); else this.tools.store?.removeItem(KEPT); } catch { /* A full or refused store: the queue still lives in this window */ } }
  get waiting() { return this.queue.length; }
  /** Tries again now, for when the connection returns. */
  retry() { if (this.queue.length && !this.sending) { this.tries = 0; void this.send(); } }

  private async send(): Promise<void> {
    if (this.sending || !this.queue.length || this.status === "stopped") return;
    this.sending = true; const c = this.queue[0], body = JSON.stringify(c); let answer: Reply | null = null;
    // Small ones may finish even while the page is closing.
    try { answer = await this.tools.fetch("/api/map", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: body.length < 60_000 }); } catch { /* No connection */ }
    this.sending = false;
    if (answer?.ok || (answer && answer.status >= 400 && answer.status < 500 && answer.status !== 401 && answer.status !== 408 && answer.status !== 429)) {
      this.queue = this.queue.slice(1); this.tries = 0; this.keep();
      if (!answer.ok) { this.stale = true; const said = (await answer.json().catch(() => null)) as { error?: { message?: string } } | null; this.tools.refused(said?.error?.message ?? "That change wasn’t saved."); }
      if (this.queue.length) { this.status = "saving"; this.tell(); return this.send(); }
      this.status = "saved"; this.tell(); if (this.stale) await this.reload(); return;
    }
    this.status = answer?.status === 401 ? "stopped" : "offline"; this.tell();
    if (this.status === "offline") { this.again = this.tools.wait(() => { if (!this.sending) void this.send(); }, RETRY[Math.min(this.tries++, RETRY.length - 1)]); }
  }
  /** Reads the map again, unless something is still on its way there. */
  async reload() {
    const before = this.past.length + this.future.length; let data: MapData;
    try { const r = await this.tools.fetch("/api/map"); if (!r.ok) return; data = (await r.json()) as MapData; } catch { return; }
    if (this.queue.length || this.sending || before !== this.past.length + this.future.length) return;
    this.stale = false; this.state = { ...this.state, ...data }; this.tell();
  }
}
