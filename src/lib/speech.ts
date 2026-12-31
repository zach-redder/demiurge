/** Reading a text aloud: how it's cut, which voice speaks, and what happens when. The browser's own speech sits behind `Synth`. */
export type Piece = { from: number; to: number; text: string };

/** Browsers drop long passages halfway, so nothing longer is ever said at once. */
const LONGEST = 240;
const SHORTENED = /(?:^|[\s(“"‘'])(?:Mr|Mrs|Ms|Mx|Dr|St|Sr|Jr|Prof|Capt|Cmdr|Lt|Sgt|Gen|Col|Rev|Hon|No|vs|etc|\p{Lu})\.\s*$/u;
export function pieces(text: string): Piece[] {
  const out: Piece[] = [], cut = new Intl.Segmenter("en", { granularity: "sentence" });
  const add = (from: number, to: number) => {
    while (from < to && /\s/.test(text[from])) from++;
    while (to > from && /\s/.test(text[to - 1])) to--;
    if (to - from > LONGEST) {
      const part = text.slice(from, from + LONGEST), pause = Math.max(...[", ", "; ", ": ", "— "].map((p) => part.lastIndexOf(p) + 1)), at = pause > LONGEST / 3 ? pause : part.lastIndexOf(" ") > 0 ? part.lastIndexOf(" ") : LONGEST;
      add(from, from + at); add(from + at, to); return;
    }
    if (/[\p{L}\p{N}]/u.test(text.slice(from, to))) out.push({ from, to, text: text.slice(from, to) });
  };
  for (const line of text.matchAll(/[^\n]+/g)) {
    let from: number | null = null, to = 0;
    for (const s of cut.segment(line[0])) {
      from ??= line.index + s.index; to = line.index + s.index + s.segment.length;
      if (SHORTENED.test(text.slice(from, to))) continue;
      add(from, to); from = null;
    }
    if (from !== null) add(from, to);
  }
  return out;
}

export type VoiceLike = Pick<SpeechSynthesisVoice, "name" | "lang" | "localService" | "voiceURI" | "default">;
/** Online voices send the text to the company that made them, so one is only used when the owner picked it. */
export function chooseVoice<V extends VoiceLike>(voices: V[], kept: string | null, language: string): V | null {
  const was = voices.find((v) => v.voiceURI === kept); if (was) return was;
  const bare = (l: string) => l.toLowerCase().split(/[-_]/)[0], same = (l: string) => l.toLowerCase().replace("_", "-") === language.toLowerCase();
  const score = (v: V) => (same(v.lang) ? 8 : bare(v.lang) === bare(language) ? 4 : 0) + (/natural|premium|enhanced/i.test(v.name) ? 2 : 0) + (v.default ? 1 : 0);
  return voices.filter((v) => v.localService).sort((a, b) => score(b) - score(a))[0] ?? null;
}

export type Said = { text: string; rate: number; voice: string; onEnd: () => void; onError: (why: string) => void };
export type Synth = { voices: () => VoiceLike[]; speak: (s: Said) => void; cancel: () => void };
/** A text that can be read. `move` goes that many sentences on, marks the one it lands on, and gives its words, or null past the end. */
export type Source = { title: string; move: (step: 0 | 1 | -1) => string | null; clear: () => void };
/** `silent`: no voice on this computer to use. `failed`: a voice stopped by itself. */
export type Reading = { on: boolean; playing: boolean; title: string; rate: number; voice: string | null; trouble: "silent" | "failed" | null };
export const rates = [0.8, 1, 1.2, 1.5, 2];

type Kept = Pick<Storage, "getItem" | "setItem">;
const KEY = "demiurge:voice";
export class Reader {
  private listeners = new Set<() => void>(); private source: Source | null = null; private after: (s: Source) => Source | null = () => null; private turn = 0; private s: Reading;
  constructor(private synth: Synth, private store: Kept, private language: string) {
    let was: { rate?: unknown; voice?: unknown } = {}; try { was = JSON.parse(store.getItem(KEY) ?? "{}") as typeof was; } catch { /* Nothing worth keeping */ }
    this.s = { on: false, playing: false, title: "", rate: rates.includes(was.rate as number) ? (was.rate as number) : 1, voice: typeof was.voice === "string" ? was.voice : null, trouble: null };
  }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.s;
  voices = () => this.synth.voices();
  private set(p: Partial<Reading>) { this.s = { ...this.s, ...p }; for (const f of this.listeners) f(); }
  private hush() { this.turn++; this.synth.cancel(); }
  private keep() { try { this.store.setItem(KEY, JSON.stringify({ rate: this.s.rate, voice: this.s.voice })); } catch { /* A full or closed store only means it isn't remembered */ } }

  start(source: Source, after: (s: Source) => Source | null = () => null) { this.hush(); if (this.source !== source) this.source?.clear(); this.source = source; this.after = after; this.set({ on: true, playing: true, title: source.title, trouble: null }); this.say(0); }
  stop = () => { this.hush(); this.source?.clear(); this.source = null; this.set({ on: false, playing: false, title: "", trouble: null }); };
  toggle = () => { if (!this.source) return; this.hush(); if (this.s.playing) this.set({ playing: false }); else { this.set({ playing: true, trouble: null }); this.say(0); } };
  skip = (step: 1 | -1) => { if (!this.source) return; this.hush(); if (this.s.playing) this.say(step); else this.source.move(step); };
  setRate = (rate: number) => { this.set({ rate }); this.keep(); this.again(); };
  setVoice = (voice: string) => { this.set({ voice, trouble: null, playing: this.s.on }); this.keep(); this.again(); };
  /** Browsers find their voices a moment after they're first asked. */
  voicesChanged = () => { if (this.s.on && this.s.trouble === "silent") { this.set({ playing: true, trouble: null }); this.say(0); } else this.set({}); };
  gone(source: Source) { if (this.source === source) this.stop(); }
  private again() { if (this.s.on && this.s.playing) { this.hush(); this.say(0); } }

  private say(step: 0 | 1 | -1) {
    const voice = chooseVoice(this.synth.voices(), this.s.voice, this.language); if (!voice) return this.set({ playing: false, trouble: "silent" });
    let text = this.source!.move(step);
    while (text === null) { const next = this.after(this.source!); this.source!.clear(); if (!next) { this.source = null; return this.stop(); } this.source = next; this.set({ title: next.title }); text = next.move(0); }
    const turn = ++this.turn, mine = () => turn === this.turn;
    this.synth.speak({ text, rate: this.s.rate, voice: voice.voiceURI, onEnd: () => { if (mine()) this.say(1); }, onError: () => { if (mine()) { this.turn++; this.set({ playing: false, trouble: "failed" }); } } });
  }
}
