import type { Times } from "./calendar";
import type { Board } from "./board";
import type { Drawing } from "./chart";
import type { Doc } from "./doc";
import type { Cover } from "./tint";
import type { Work } from "./work";

export type Patch = Partial<{
  title: string; aliases: string[]; summary: string; body: Doc | null; fields: Record<string, string | number | boolean | null>; authorNotes: string; times: Times; canon: string; accent: string | null; icon: string | null; imageId: string | null; cover: Cover | null; work: Work; drawing: Drawing; board: Board;
}>;
export type Change = { patch: Patch; links: Record<string, string[]> };
export type SaveStatus = "saved" | "saving" | "offline" | "conflict" | "gone" | "refused";
export type Draft = Change & { version: number; at: number };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Options = {
  id: string; version: number; store: Store; send?: (url: string, init: RequestInit) => Promise<Response>; /** Counts the words written that day */ countDays?: boolean; delay?: number; retry?: number;
  onStatus: (status: SaveStatus) => void; onSaved?: (change: Change) => void;
};

const draftKey = (id: string) => `demiurge-unsaved-${id}`;
export function readDraft(store: Store, id: string): Draft | null {
  try { const d = JSON.parse(store.getItem(draftKey(id)) ?? "null") as Draft | null; return d && typeof d.version === "number" && d.patch && d.links ? d : null; } catch { return null; }
}
export const dropDraft = (store: Store, id: string) => store.removeItem(draftKey(id));
const merge = (a: Change, b: Change): Change => ({ patch: { ...a.patch, ...b.patch, ...(a.patch.fields || b.patch.fields ? { fields: { ...a.patch.fields, ...b.patch.fields } } : {}), ...(a.patch.work || b.patch.work ? { work: { ...a.patch.work, ...b.patch.work } } : {}) }, links: { ...a.links, ...b.links } });
/** Today by the owner's clock, not by the server's. */
export const localDay = (at = new Date()) => `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`;
const isEmpty = (c: Change) => !Object.keys(c.patch).length && !Object.keys(c.links).length;

const busy = new Set<Autosaver>();
/** Saves whatever is still waiting on any page. False when something couldn't be saved. */
export async function saveEverything() {
  for (let i = 0; i < 20 && busy.size; i++) { await Promise.all([...busy].map((s) => s.flush())); if (busy.size) await new Promise((r) => setTimeout(r, 100)); }
  return !busy.size;
}

/**
 * Saves changes shortly after they're made, one request at a time. Until the server confirms,
 * a copy stays in the browser, so a crash, a closed tab or a lost connection loses nothing.
 */
export class Autosaver {
  version: number;
  status: SaveStatus = "saved";
  private waiting: Change = { patch: {}, links: {} };
  private sending: Change | null = null;
  private body: (() => Doc) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private newest = 0;
  constructor(private o: Options) { this.version = o.version; }

  /** Who to tell once the server has it */
  tell(onSaved: (change: Change) => void) { this.o.onSaved = onSaved; }
  get unsaved() { return Boolean(this.body || this.sending) || !isEmpty(this.waiting); }
  private set(status: SaveStatus) { if (status !== this.status) { this.status = status; this.o.onStatus(status); } }

  /** Read while presenting: the server made it unsavable, so nothing is tried or kept. */
  get readOnly() { return this.version < 0; }
  change(patch: Patch, links: Record<string, string[]> = {}) { if (this.readOnly) return; this.waiting = merge(this.waiting, { patch, links }); this.schedule(); }
  /** The text is read only when it's time to save, because turning a long manuscript into JSON on every key press would be felt. */
  bodyChanged(read: () => Doc) { if (this.readOnly) return; this.body = read; this.schedule(); }

  private schedule(delay = this.o.delay ?? 700) {
    busy.add(this);
    if (this.status === "conflict" || this.status === "gone") return this.keep();
    if (this.status !== "offline") this.set("saving");
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }
  private collect() { if (this.body) { this.waiting = merge(this.waiting, { patch: { body: this.body() }, links: {} }); this.body = null; } }
  private keep() {
    this.collect();
    const all = this.sending ? merge(this.sending, this.waiting) : this.waiting;
    if (isEmpty(all)) return;
    try { this.o.store.setItem(draftKey(this.o.id), JSON.stringify({ ...all, version: this.version, at: Date.now() } satisfies Draft)); } catch { /* The browser's storage is full; the server copy still counts */ }
  }

  /** Saves now. With `closing`, the request may outlive the page. */
  async flush(closing = false): Promise<void> {
    clearTimeout(this.timer);
    this.keep();
    if (this.sending || isEmpty(this.waiting) || this.status === "conflict" || this.status === "gone") return;
    this.sending = this.waiting;
    this.waiting = { patch: {}, links: {} };
    if (this.status !== "offline") this.set("saving");
    const text = JSON.stringify({ version: this.version, patch: this.sending.patch, links: this.sending.links, ...(this.o.countDays && this.sending.patch.body !== undefined ? { day: localDay() } : {}) });
    let response: Response;
    try {
      // Browsers refuse a closing request over 64 KB; the kept copy covers that.
      response = await (this.o.send ?? fetch)(`/api/entries/${this.o.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: text, keepalive: closing && text.length < 20_000 });
    } catch { return this.failed("offline"); }
    if (response.status === 409) { this.newest = ((await response.json()) as { version: number }).version; return this.failed("conflict"); }
    if (response.status === 404) return this.failed("gone");
    if (response.status === 400) return this.failed("refused");
    if (!response.ok) return this.failed("offline");
    const saved = this.sending;
    this.version = ((await response.json()) as { version: number }).version;
    this.sending = null;
    dropDraft(this.o.store, this.o.id);
    this.o.onSaved?.(saved);
    if (this.unsaved) { this.keep(); this.set("saving"); this.schedule(0); } else { busy.delete(this); this.set("saved"); }
  }
  private failed(status: SaveStatus) {
    this.waiting = merge(this.sending!, this.waiting);
    this.sending = null;
    this.keep();
    this.set(status);
    if (status === "offline") { clearTimeout(this.timer); this.timer = setTimeout(() => void this.flush(), this.o.retry ?? 5000); }
  }

  /** After a conflict: save this page's text on top of the newer version, which stays in the history. Also tries again once a trashed page is back. */
  keepMine() { if (this.newest) this.version = this.newest; this.status = "saving"; this.o.onStatus("saving"); return this.flush(); }
  /** After a conflict, or when the server has something newer: forget what's here. */
  reset(version: number) { clearTimeout(this.timer); this.waiting = { patch: {}, links: {} }; this.body = null; this.version = version; dropDraft(this.o.store, this.o.id); busy.delete(this); this.set("saved"); }
  /** Leaving the page: save what's left. */
  close() { clearTimeout(this.timer); if (this.status === "conflict" || this.status === "gone" || this.status === "refused") busy.delete(this); if (this.unsaved) void this.flush(true); }
}
