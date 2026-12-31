import { describe, expect, it } from "vitest";
import { chooseVoice, pieces, Reader, type Said, type Source, type Synth, type VoiceLike } from "@/lib/speech";

const texts = (s: string) => pieces(s).map((p) => p.text);
describe("splitting a text to be read", () => {
  it("reads sentence by sentence and never across paragraphs", () => {
    expect(texts("The kiln cooled. Nobody spoke!\nWhy not?")).toEqual(["The kiln cooled.", "Nobody spoke!", "Why not?"]);
  });
  it("keeps titles, initials and speech together", () => {
    expect(texts("Dr. Varn met Mr. Holt at noon. They left.")).toEqual(["Dr. Varn met Mr. Holt at noon.", "They left."]);
    expect(texts("J. R. Venn wrote it. It sold.")).toEqual(["J. R. Venn wrote it.", "It sold."]);
  });
  it("knows where each piece stands", () => {
    const s = "  One here.  Two here.\n\nThree."; for (const p of pieces(s)) expect(s.slice(p.from, p.to)).toBe(p.text);
  });
  it("cuts very long sentences at a pause, losing nothing", () => {
    const s = `${"and the river ran on, ".repeat(40)}until it stopped.`, all = pieces(s);
    expect(all.every((p) => p.text.length <= 240)).toBe(true); expect(all.map((p) => p.text).join(" ")).toBe(s);
    const wall = "a".repeat(900); expect(pieces(wall).map((p) => p.text).join("")).toBe(wall);
  });
  it("leaves out lines with nothing to say", () => { expect(texts("***\n \n…\nGo.")).toEqual(["Go."]); expect(pieces("")).toEqual([]); });
});

const voice = (name: string, lang: string, localService: boolean, isDefault = false): VoiceLike => ({ name, lang, localService, voiceURI: name, default: isDefault });
describe("choosing a voice", () => {
  const all = [voice("Online One", "en-US", false, true), voice("Hedda", "de-DE", true), voice("David", "en-US", true), voice("Hazel", "en-GB", true)];
  it("takes one on this computer in the reader's language", () => { expect(chooseVoice(all, null, "en-GB")?.name).toBe("Hazel"); expect(chooseVoice(all, null, "en-AU")?.name).toBe("David"); });
  it("keeps what was chosen before, even online", () => { expect(chooseVoice(all, "Online One", "en-US")?.name).toBe("Online One"); });
  it("never chooses an online voice by itself", () => { expect(chooseVoice([all[0]], null, "en-US")).toBeNull(); expect(chooseVoice([all[0]], "Gone", "en-US")).toBeNull(); });
});

/** A voice that speaks when told to. */
function fake() {
  const said: Said[] = []; let now: Said | null = null;
  const synth: Synth = { voices: () => [voice("David", "en-US", true)], speak: (s) => { said.push(s); now = s; }, cancel: () => { now?.onEnd(); now = null; } };
  return { synth, said, words: () => said.map((s) => s.text), end: () => { const s = now; now = null; s?.onEnd(); }, fail: () => { const s = now; now = null; s?.onError("network"); } };
}
const source = (list: string[], title = "A scene"): Source & { at: number; cleared: boolean } => ({ title, at: 0, cleared: false, move(step) { const to = this.at + step; if (to < 0) return list[this.at]; if (to >= list.length) return null; this.at = to; return list[to]; }, clear() { this.cleared = true; } });
const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("reading aloud", () => {
  it("goes from sentence to sentence, then on to the next text, then stops", () => {
    const f = fake(), a = source(["One.", "Two."]), b = source(["Three."], "Next"), r = new Reader(f.synth, store(), "en-US");
    r.start(a, (s) => (s === a ? b : null)); f.end(); expect(r.snapshot().title).toBe("A scene"); f.end(); expect(r.snapshot().title).toBe("Next"); expect(a.cleared).toBe(true); f.end();
    expect(f.words()).toEqual(["One.", "Two.", "Three."]); expect(r.snapshot().on).toBe(false); expect(b.cleared).toBe(true);
  });
  it("pauses, and starts the same sentence again", () => {
    const f = fake(), r = new Reader(f.synth, store(), "en-US"); r.start(source(["One.", "Two."])); r.toggle(); expect(r.snapshot()).toMatchObject({ on: true, playing: false }); expect(f.words()).toEqual(["One."]);
    r.toggle(); expect(f.words()).toEqual(["One.", "One."]); f.end(); expect(f.words().at(-1)).toBe("Two.");
  });
  it("skips both ways, also while paused", () => {
    const f = fake(), r = new Reader(f.synth, store(), "en-US"); r.start(source(["One.", "Two.", "Three."])); r.skip(1); r.skip(1); r.skip(-1); expect(f.words()).toEqual(["One.", "Two.", "Three.", "Two."]);
    r.toggle(); r.skip(1); expect(f.words()).toHaveLength(4); r.toggle(); expect(f.words().at(-1)).toBe("Three.");
  });
  it("changes speed at once and remembers it", () => {
    const f = fake(), kept = store(), r = new Reader(f.synth, kept, "en-US"); r.start(source(["One."])); r.setRate(1.5); expect(f.said.at(-1)).toMatchObject({ text: "One.", rate: 1.5 }); expect(new Reader(f.synth, kept, "en-US").snapshot().rate).toBe(1.5);
  });
  it("stops when its text goes away, and only then", () => {
    const f = fake(), a = source(["One."]), r = new Reader(f.synth, store(), "en-US"); r.start(a); r.gone(source(["Other."])); expect(r.snapshot().on).toBe(true); r.gone(a); expect(r.snapshot().on).toBe(false); f.end(); expect(f.words()).toEqual(["One."]);
  });
  it("says so when a voice fails or there is none", () => {
    const f = fake(), r = new Reader(f.synth, store(), "en-US"); r.start(source(["One."])); f.fail(); expect(r.snapshot()).toMatchObject({ on: true, playing: false, trouble: "failed" }); r.toggle(); expect(r.snapshot().trouble).toBeNull();
    const none = new Reader({ ...f.synth, voices: () => [] }, store(), "en-US"); none.start(source(["One."])); expect(none.snapshot()).toMatchObject({ on: true, playing: false, trouble: "silent" });
  });
  it("starts by itself once the browser has found its voices", () => {
    const f = fake(); let voices: VoiceLike[] = []; const r = new Reader({ ...f.synth, voices: () => voices }, store(), "en-US"); r.start(source(["One."])); expect(f.words()).toEqual([]); voices = [voice("David", "en-US", true)]; r.voicesChanged(); expect(f.words()).toEqual(["One."]);
  });
});
