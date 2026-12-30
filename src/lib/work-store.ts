import type { SaveState } from "@/components/ui/feedback";
import type { WorkData, WorkPart } from "@/server/world/work";
import type { WorkChange } from "@/server/world/work-schemas";
import { Autosaver, dropDraft, localDay, readDraft, type Draft, type Patch, type SaveStatus } from "./autosave";
import { countWords, plainText, type Doc } from "./doc";
import { applyWork, makes, needsReading } from "./work-state";

type Tools = {
  fetch: (url: string, init?: RequestInit) => Promise<Response>; store: Pick<Storage, "getItem" | "setItem" | "removeItem">; wait: (fn: () => void, ms: number) => unknown;
  typeIdOf: (key: string) => string | undefined; refused: (message: string) => void; /** How long to wait after typing */ delay?: number;
};
type Page = WorkData["pages"][number];
export type WorkState = WorkData & { /** Goes up when a part's text was replaced from outside, so its editor starts again */ rounds: Record<string, number>; /** Work kept on this computer that doesn't fit what's on the server now */ kept: Record<string, Draft> };
const RETRY = [1000, 3000, 8000, 20_000], lasting = (status: number) => status === 401 || status === 408 || status === 429 || status >= 500;

/**
 * Holds one piece while its workspace is open. Text and facts are saved part by part, as pages are;
 * changes to how the parts fit together are sent one after another. Both survive a lost connection or a closed tab.
 */
export class WorkStore {
  state: WorkState;
  private queue: WorkChange[] = []; private sending = false; private tries = 0; private trouble: "offline" | "stopped" | null = null; private stale = false;
  private savers = new Map<string, Autosaver>(); private statuses = new Map<string, SaveStatus>(); private texts = new Map<string, Doc | null>(); private asked = new Map<string, Promise<Doc | null>>(); private heard = new Set<() => void>(); private waiting = new Set<() => void>(); private changes = 0;

  constructor(data: WorkData, private tools: Tools) {
    this.state = { ...data, rounds: {}, kept: {} };
    try { const kept = JSON.parse(tools.store.getItem(this.key) ?? "[]") as WorkChange[]; if (Array.isArray(kept) && kept.length) { this.queue = kept; this.stale = true; for (const c of kept) this.state = { ...this.state, ...applyWork(this.state, c, tools.typeIdOf) }; } } catch { tools.store.removeItem(this.key); }
  }
  private get key() { return `demiurge:work-${this.state.id}`; }
  subscribe = (fn: () => void) => { this.heard.add(fn); return () => { this.heard.delete(fn); }; };
  snapshot = () => this.state;
  private set(patch: Partial<WorkState>) { this.state = { ...this.state, ...patch }; this.heard.forEach((f) => f()); }
  private tell() { this.set({}); if (!this.queue.length) { this.waiting.forEach((f) => f()); this.waiting.clear(); } }

  /** Picks up what an earlier visit couldn't save. Called once the workspace is showing. */
  start() {
    for (const p of this.state.parts) {
      const draft = readDraft(this.tools.store, p.id); if (!draft || this.savers.get(p.id)?.unsaved) continue;
      // Nothing newer on the server: it's simply the next save. Otherwise the owner chooses.
      if (draft.version === p.version) this.bringBack(p.id, draft); else this.set({ kept: { ...this.state.kept, [p.id]: draft } });
    }
    if (this.queue.length) void this.send();
  }
  bringBack(id: string, draft = this.state.kept[id]) {
    if (!draft) return;
    const { body, ...patch } = draft.patch; this.settle(id);
    if (body !== undefined) { this.texts.set(id, body); this.again(id); }
    this.save(id, { ...patch, ...(body !== undefined ? { body } : {}) }, draft.links);
  }
  discard(id: string) { dropDraft(this.tools.store, id); this.settle(id); }
  private settle(id: string) { const { [id]: _, ...kept } = this.state.kept; this.set({ kept }); }
  private again(id: string) { this.set({ rounds: { ...this.state.rounds, [id]: (this.state.rounds[id] ?? 0) + 1 } }); }

  part = (id: string) => this.state.parts.find((p) => p.id === id);
  private patchPart(id: string, change: (p: WorkPart) => WorkPart) { this.set({ parts: this.state.parts.map((p) => (p.id === id ? change(p) : p)) }); }

  // ---------------------------------------------------------------- one part's text and facts
  private saver(id: string): Autosaver {
    const known = this.savers.get(id); if (known) return known;
    const s: Autosaver = new Autosaver({
      id, version: this.part(id)?.version ?? 1, store: this.tools.store, countDays: true, delay: this.tools.delay,
      // A part made a moment ago must reach the server before anything written in it.
      send: async (url, init) => { while (this.queue.some((c) => makes(c, id))) await new Promise<void>((go) => this.waiting.add(go)); return this.tools.fetch(url, init); },
      onStatus: (status) => { this.statuses.set(id, status); this.set({}); },
      onSaved: ({ patch, links }) => {
        const words = patch.body === undefined ? null : countWords(plainText(patch.body)), by = words === null ? 0 : words - (this.part(id)?.words ?? 0), today = localDay();
        this.patchPart(id, (p) => ({ ...p, version: s.version, words: words ?? p.words }));
        if (by) this.set({ days: this.state.days.some((d) => d.day === today) ? this.state.days.map((d) => (d.day === today ? { ...d, words: d.words + by } : d)) : [...this.state.days, { day: today, words: by }] });
        if (Object.keys(links).length) { this.stale = true; void this.settleDown(); }
      },
    });
    this.savers.set(id, s); return s;
  }
  /** Changes a part's facts at once here, and shortly after on the server. */
  save(id: string, patch: Patch, links: Record<string, string[]> = {}, pages: { id: string; title: string }[] = []) {
    const { body: _, fields, work, ...rest } = patch;
    this.know(pages);
    this.patchPart(id, (p) => ({ ...p, ...(rest as Partial<WorkPart>), fields: { ...p.fields, ...fields }, work: { ...p.work, ...work }, links: { ...p.links, ...links } }));
    this.saver(id).change(patch, links);
  }
  bodyChanged(id: string, read: () => Doc) { this.saver(id).bodyChanged(() => { const doc = read(); this.texts.set(id, doc); return doc; }); }
  /** An editor is closing; its text stays here for the next one. */
  keepText(id: string, doc: Doc) { this.texts.set(id, doc); if (this.savers.get(id)?.unsaved) this.bodyChanged(id, () => doc); }
  known = (id: string) => (this.texts.has(id) ? { body: this.texts.get(id)! } : null);
  text(id: string): Promise<Doc | null> {
    if (this.texts.has(id)) return Promise.resolve(this.texts.get(id)!);
    const now = this.asked.get(id); if (now) return now;
    const read = (async () => {
      while (this.queue.some((c) => makes(c, id))) await new Promise<void>((go) => this.waiting.add(go));
      const r = await this.tools.fetch(`/api/work/${id}?text`); if (!r.ok) throw new Error("That text didn’t load.");
      const { version, body } = (await r.json()) as { version: number; body: Doc | null }, s = this.saver(id);
      if (this.texts.has(id)) return this.texts.get(id)!;
      if (version > s.version && !s.unsaved) { s.version = version; this.patchPart(id, (p) => ({ ...p, version })); }
      this.texts.set(id, body); return body;
    })().finally(() => this.asked.delete(id));
    this.asked.set(id, read); return read;
  }
  statusOf = (id: string): SaveStatus => this.statuses.get(id) ?? "saved";
  keepMine(id: string) { return this.saver(id).keepMine(); }
  /** Gives up what's here for what the server has. */
  useTheirs(id: string) { const s = this.saver(id); s.reset(s.version); this.texts.delete(id); this.again(id); this.stale = true; void this.settleDown(); }
  know(pages: { id: string; title: string }[]) {
    const fresh = pages.filter((p) => !this.state.pages.some((x) => x.id === p.id)); if (!fresh.length) return;
    this.set({ pages: [...this.state.pages, ...fresh.map((p) => ({ summary: "", canon: "Draft", accent: null, icon: null, imageId: null, typeId: "", updatedAt: new Date(), pinnedAt: null, ...p }) as Page)] });
  }

  // ---------------------------------------------------------------- how the parts fit together
  do(...changes: WorkChange[]) {
    if ((this.part(this.state.id)?.version ?? 1) < 0) return this.tools.refused("You’re presenting, so nothing can be changed.");
    this.changes++;
    for (const c of changes) {
      if (c.op === "part.copy" && this.texts.has(c.id)) this.texts.set(c.newId, this.texts.get(c.id)!);
      if (c.op === "part.add") this.texts.set(c.id, c.body ?? null);
      this.state = { ...this.state, ...applyWork(this.state, c, this.tools.typeIdOf) }; this.queue.push(c); if (needsReading(c)) this.stale = true;
    }
    this.keep(); this.tell(); void this.send();
  }
  add(type: string, parentId: string, more: Partial<Extract<WorkChange, { op: "part.add" }>> = {}) { const id = crypto.randomUUID(); this.do({ op: "part.add", id, parentId, type, title: "", ...more }); return id; }
  private keep() { try { if (this.queue.length) this.tools.store.setItem(this.key, JSON.stringify(this.queue)); else this.tools.store.removeItem(this.key); } catch { /* A full store: the queue still lives in this window */ } }

  private async send(): Promise<void> {
    if (this.sending || !this.queue.length || this.trouble === "stopped") return;
    this.sending = true; const c = this.queue[0]; let answer: Response | null = null;
    // A copy must hold the newest words, and what goes to the trash must be whole.
    if (c.op === "part.copy" || c.op === "part.remove") await this.flushText();
    const body = JSON.stringify(c);
    try { answer = await this.tools.fetch(`/api/work/${this.state.id}`, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: body.length < 20_000 }); } catch { /* No connection */ }
    this.sending = false;
    if (answer && !(lasting(answer.status) && !answer.ok)) {
      this.queue.shift(); this.tries = 0; this.trouble = null; this.keep();
      if (!answer.ok) { this.stale = true; const said = (await answer.json().catch(() => null)) as { error?: { message?: string } } | null; this.tools.refused(said?.error?.message ?? "That change wasn’t saved."); }
      this.tell(); if (this.queue.length) return this.send();
      return this.settleDown();
    }
    this.trouble = answer?.status === 401 ? "stopped" : "offline"; this.tell();
    if (this.trouble === "offline") this.tools.wait(() => void this.send(), RETRY[Math.min(this.tries++, RETRY.length - 1)]);
  }
  private async settleDown() { if (this.stale && !this.queue.length && !this.sending) { this.stale = false; await this.reload(); } }
  /** Reads the piece again. What's being written here stays as it is. */
  async reload() {
    const before = this.changes; let data: WorkData;
    try { const r = await this.tools.fetch(`/api/work/${this.state.id}`); if (!r.ok) return; data = (await r.json()) as WorkData; } catch { return; }
    if (this.queue.length || this.sending || before !== this.changes) { this.stale = true; return; }
    const rounds = { ...this.state.rounds };
    const parts = data.parts.map((p) => {
      const s = this.savers.get(p.id), mine = this.part(p.id);
      if (!mine) return p;
      if (s && (s.unsaved || p.version < s.version)) return { ...mine, parentId: p.parentId, position: p.position };
      if (p.version > (s?.version ?? mine.version)) { if (s) s.version = p.version; if (this.texts.delete(p.id)) rounds[p.id] = (rounds[p.id] ?? 0) + 1; }
      return p;
    });
    this.set({ ...data, parts, rounds });
  }

  // ---------------------------------------------------------------- the whole
  get status(): SaveState {
    const all = [...this.statuses.values()];
    if (this.trouble === "stopped" || all.some((s) => s === "conflict" || s === "gone" || s === "refused")) return "stopped";
    if (this.trouble || all.includes("offline")) return "offline";
    return this.queue.length || all.includes("saving") ? "saving" : "saved";
  }
  get unsaved() { return this.queue.length > 0 || [...this.savers.values()].some((s) => s.unsaved); }
  private flushText = async (closing = false) => { await Promise.all([...this.savers.values()].filter((s) => s.unsaved).map((s) => s.flush(closing))); };
  /** Saves everything now, and says whether it all arrived. */
  async flush(closing = false) { await this.flushText(closing); if (this.queue.length && !this.sending) await this.send(); return !this.unsaved; }
  retry() { this.tries = 0; if (this.queue.length) void this.send(); }
}
