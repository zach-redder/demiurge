import type { AssistantStatus } from "./assistant";
import type { EditorNote, Named, NoteStatus } from "./editor";

/** A text that's open on the screen, and what the desk may ask of it. */
export type OpenText = {
  id: string; title: () => string; /** Saves what's typed, so what's read is what's on the screen. Says whether it all arrived */ flush: () => Promise<boolean>;
  /** Whether spelling may be read while it's being edited */ auto: boolean; apply: (n: EditorNote) => boolean; show: (n: EditorNote) => void;
  /** Pages it names without a link, and making that link */ unlinked: (pages: Named[]) => { id: string; title: string; text: string }[]; link: (id: string, pages: Named[]) => void;
  /** What a question about it can start from */ facts: () => { empty: string[]; linked: string[] };
};
export type Estimate = { ready: boolean; cost: number; scenes: number; unread: number; parts: { id: string; title: string }[]; piece: { id: string; title: string } | null };
export type DeskJob = { label: string; done: number; total: number };
export type DeskState = {
  editing: boolean; status: AssistantStatus | null; active: string | null; notes: Record<string, EditorNote[]>; /** What it said about a text as a whole */ overall: Record<string, string>; titles: Record<string, string>;
  job: DeskJob | null; /** Texts whose spelling is being read */ reading: string[]; error: string | null; /** Goes up a moment after something was typed */ moved: number;
};
type Tools = { fetch: (url: string, init?: RequestInit) => Promise<Response>; wait: (fn: () => void, ms: number) => unknown; stopWaiting: (t: never) => void; remember: (editing: boolean) => void };
const IDLE = 4000;

/** Holds the editor's notes for every open text: when they're asked for, shown, applied and let go. It never changes a text without being told to. */
export class EditorDesk {
  state: DeskState;
  private heard = new Set<() => void>(); private texts = new Map<string, OpenText>(); private timers = new Map<string, unknown>(); private busy = new Set<string>(); private again = new Set<string>(); private stopper: AbortController | null = null;
  constructor(editing: boolean, private tools: Tools) { this.state = { editing, status: null, active: null, notes: {}, overall: {}, titles: {}, job: null, reading: [], error: null, moved: 0 }; }
  subscribe = (fn: () => void) => { this.heard.add(fn); return () => { this.heard.delete(fn); }; };
  snapshot = () => this.state;
  private set(p: Partial<DeskState>) { this.state = { ...this.state, ...p }; this.heard.forEach((f) => f()); }

  private async ask<T>(job: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    let r: Response;
    try { r = await this.tools.fetch(`/api/assistant/${job}`, body === undefined ? { signal } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal }); } catch (e) { if (signal?.aborted) throw e; throw new Error("The site can’t be reached. Check your connection and try again."); }
    if (r.ok) return r.json() as Promise<T>;
    throw new Error(((await r.json().catch(() => null)) as { error?: { message?: string } } | null)?.error?.message ?? "Something went wrong. Try again.");
  }
  /** Runs one thing at a time, says how it's going, and turns a failure into words on the screen. */
  private async run<T>(label: string, work: (signal: AbortSignal, step: (j: Partial<DeskJob>) => void) => Promise<T>): Promise<T | null> {
    if (this.state.job) return null;
    const stop = (this.stopper = new AbortController()); this.set({ job: { label, done: 0, total: 0 }, error: null });
    try { return await work(stop.signal, (j) => { if (this.state.job) this.set({ job: { ...this.state.job, ...j } }); }); }
    catch (e) { if (!stop.signal.aborted) this.set({ error: e instanceof Error ? e.message : "Something went wrong. Try again." }); return null; }
    finally { this.stopper = null; this.set({ job: null }); void this.refreshStatus(); }
  }
  stop() { this.stopper?.abort(); }
  clearError() { this.set({ error: null }); }

  async refreshStatus() { try { this.set({ status: await this.ask<AssistantStatus>("status") }); } catch { /* It's asked again before anything is spent */ } }
  setStatus(status: AssistantStatus) { this.set({ status }); }

  /** Called when a text appears. What comes back takes it off the desk again. */
  open(text: OpenText) {
    this.texts.set(text.id, text); this.set({ active: text.id }); if (this.state.editing) void this.begin(text.id);
    return () => { if (this.texts.get(text.id) !== text) return; this.texts.delete(text.id); this.quiet(text.id); if (this.state.active === text.id) this.set({ active: [...this.texts.keys()].at(-1) ?? null }); };
  }
  focus(id: string) { if (this.texts.has(id) && this.state.active !== id) this.set({ active: id }); }
  textOf = (id: string | null) => (id ? this.texts.get(id) : undefined);

  setEditing(editing: boolean) {
    if (editing === this.state.editing) return;
    this.set({ editing, error: null }); this.tools.remember(editing);
    if (editing) for (const id of this.texts.keys()) void this.begin(id); else { for (const id of this.timers.keys()) this.quiet(id); this.stop(); }
  }
  private async begin(id: string) {
    if (!this.state.status) await this.refreshStatus();
    await this.load(id); this.typed(id, 0);
  }
  async load(id: string, all = false) {
    try { const got = await this.ask<{ notes: EditorNote[]; titles: Record<string, string> }>(`notes?id=${id}${all ? "&all" : ""}`), by = Map.groupBy(got.notes, (n) => n.entryId); this.set({ notes: { ...this.state.notes, ...Object.fromEntries([id, ...Object.keys(got.titles)].map((x) => [x, by.get(x) ?? []])) }, titles: { ...this.state.titles, ...got.titles } }); } catch (e) { this.set({ error: e instanceof Error ? e.message : null }); }
  }

  private quiet(id: string) { const t = this.timers.get(id); if (t !== undefined) this.tools.stopWaiting(t as never); this.timers.delete(id); }
  /** Something was typed. Spelling is read once the typing rests, and only while editing. */
  typed(id: string, wait = IDLE) {
    this.quiet("moved"); this.timers.set("moved", this.tools.wait(() => { this.timers.delete("moved"); this.set({ moved: this.state.moved + 1 }); }, 1200));
    if (!this.state.editing || !this.texts.get(id)?.auto || !this.state.status?.ready) return;
    this.quiet(id); this.timers.set(id, this.tools.wait(() => { this.timers.delete(id); void this.proofread(id); }, wait));
  }
  async proofread(id: string) {
    const text = this.texts.get(id); if (!text) return;
    if (this.busy.has(id)) { this.again.add(id); return; }
    this.busy.add(id); this.set({ reading: [...this.busy] });
    try {
      for (let left = 1, turns = 0; left > 0 && turns < 40 && this.state.editing && this.texts.has(id); turns++) {
        if (!(await text.flush())) break;
        const r = await this.ask<{ notes: EditorNote[]; left: number }>("proofread", { id }); left = r.left; this.put(id, r.notes);
      }
    } catch (e) { this.set({ error: e instanceof Error ? e.message : null }); }
    finally { this.busy.delete(id); this.set({ reading: [...this.busy] }); if (this.again.delete(id)) this.typed(id); }
  }
  private put(id: string, notes: EditorNote[], overall?: string) { this.set({ notes: { ...this.state.notes, [id]: notes }, ...(overall === undefined ? {} : { overall: { ...this.state.overall, [id]: overall } }) }); }

  estimate = (id: string, all: boolean) => this.ask<Estimate>(`estimate?id=${id}${all ? "&all" : ""}`);
  /** Reads scenes that changed, a few at a time, so the closer read knows what happened in them. */
  private async remember(id: string, signal: AbortSignal, step: (j: Partial<DeskJob>) => void) {
    for (let total = 0, before = Infinity; ; ) {
      const { left } = await this.ask<{ left: number }>("remember", { id }, signal);
      if (!left || left >= before) return; before = left; total = Math.max(total, left + 4); step({ label: "Catching up on the story", done: total - left, total });
    }
  }
  /** A closer look at one text, or only at a passage of it. */
  check(id: string, passage?: string) {
    return this.run(passage ? "Reading the passage" : "Reading closely", async (signal, step) => {
      if (this.texts.has(id) && !(await this.texts.get(id)!.flush())) throw new Error("Your last changes haven’t been saved yet. Try again in a moment.");
      await this.remember(id, signal, step); step({ label: passage ? "Reading the passage" : "Reading closely", done: 0, total: 0 });
      const r = await this.ask<{ notes: EditorNote[]; overall: string }>("check", { id, passage }, signal); this.put(id, r.notes, r.overall); return r.notes.length;
    });
  }
  /** The whole piece, scene by scene. What's found so far stays if it's stopped. */
  checkAll(id: string, parts: { id: string; title: string }[]) {
    return this.run("Reading the whole piece", async (signal, step) => {
      for (const t of this.texts.values()) if (!(await t.flush())) throw new Error("Your last changes haven’t been saved yet. Try again in a moment.");
      this.set({ titles: { ...this.state.titles, ...Object.fromEntries(parts.map((p) => [p.id, p.title])) } }); await this.remember(id, signal, step); let found = 0;
      for (const [i, p] of parts.entries()) { step({ label: `Reading ${p.title || "an untitled scene"}`, done: i, total: parts.length }); const r = await this.ask<{ notes: EditorNote[]; overall: string }>("check", { id: p.id }, signal); this.put(p.id, r.notes, r.overall); found += r.notes.length; }
      return found;
    });
  }

  private take(n: EditorNote) { this.put(n.entryId, (this.state.notes[n.entryId] ?? []).filter((x) => x.id !== n.id)); }
  private async settle(n: EditorNote, status: NoteStatus) {
    this.take(n);
    try { await this.ask("settle", { id: n.id, status }); } catch (e) { this.put(n.entryId, [...(this.state.notes[n.entryId] ?? []), n]); this.set({ error: e instanceof Error ? e.message : null }); }
  }
  dismiss = (n: EditorNote) => this.settle(n, "dismissed");
  async bringBack(n: EditorNote) { this.put(n.entryId, [...(this.state.notes[n.entryId] ?? []), n]); try { await this.ask("settle", { id: n.id, status: "open" }); } catch { this.take(n); } }
  /** Puts a suggestion in the text. False when the words have moved on or hold something a suggestion can't. */
  apply(n: EditorNote) { if (n.suggestion === null || !this.texts.get(n.entryId)?.apply(n)) return false; void this.settle(n, "applied"); return true; }
}
