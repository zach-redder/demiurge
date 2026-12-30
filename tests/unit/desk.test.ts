import { Editor } from "@tiptap/core";
import { Document } from "@tiptap/extension-document";
import { Paragraph } from "@tiptap/extension-paragraph";
import { Text } from "@tiptap/extension-text";
import Mention from "@tiptap/extension-mention";
import { describe, expect, it, vi } from "vitest";
import { changeFor, flatten, Notes, notesKey, unlinked, whereIs } from "@/components/editor/notes";
import { Asker } from "@/lib/asker";
import { leastChange, type EditorNote } from "@/lib/editor";
import { EditorDesk, type OpenText } from "@/lib/editor-desk";
import { questionFor } from "@/lib/questions";

const note = (p: Partial<EditorNote>): EditorNote => ({ id: "n1", entryId: "a", place: "text", kind: "spelling", quote: "teh", before: "", message: "Typo", suggestion: "the", sources: [], ...p });
const page = Mention.extend({ addAttributes: () => ({ id: {}, title: {}, label: {} }) });
const p = (...content: object[]) => ({ type: "paragraph", ...(content.length ? { content } : {}) }), t = (text: string) => ({ type: "text", text }), m = (id: string, title: string) => ({ type: "mention", attrs: { id, title, label: null } });
const write = (...content: object[]) => new Editor({ extensions: [Document, Paragraph, Text, page, Notes], content: { type: "doc", content } });
const applied = (e: Editor, n: EditorNote) => { const c = changeFor(e.state, n); if (!c) return null; e.view.dispatch(c.text ? e.state.tr.insertText(c.text, c.from, c.to) : e.state.tr.delete(c.from, c.to)); return flatten(e.state.doc).text; };

describe("marks over a text", () => {
  it("finds words across paragraphs and past links", () => {
    const e = write(p(t("One "), m("x", "Oru"), t(" went")), p(), p(t("into teh dark"))); expect(flatten(e.state.doc).text).toBe("One Oru went\ninto teh dark");
    const [a, b] = whereIs(e.state, note({}))!; expect(e.state.doc.textBetween(a, b)).toBe("teh");
  });
  it("changes as little as it can, and closes the gap a cut leaves", () => {
    expect(leastChange("teh", "the")).toEqual({ from: 1, to: 3, text: "he" });
    expect(applied(write(p(t("into teh dark"))), note({}))).toBe("into the dark");
    expect(applied(write(p(t("It was very very cold"))), note({ quote: "very very", suggestion: "very" }))).toBe("It was very cold");
    expect(applied(write(p(t("He ran, breathless, home"))), note({ quote: "ran, breathless, home", suggestion: "ran home" }))).toBe("He ran home");
    expect(applied(write(p(t("Cut this. Keep this."))), note({ quote: "Cut this.", suggestion: "" }))).toBe("Keep this.");
    expect(applied(write(p(t("Its cold"))), note({ quote: "Its", suggestion: "It's" }))).toBe("It's cold");
  });
  it("never replaces a link, and lets go once the words are gone", () => {
    expect(applied(write(p(t("See "), m("x", "Oru"), t(" now"))), note({ quote: "See Oru now", suggestion: "Look" }))).toBeNull();
    expect(applied(write(p(t("into the dark"))), note({}))).toBeNull();
  });
  it("keeps a mark while text moves around it, and drops it when its words change", () => {
    const e = write(p(t("into teh dark"))), count = () => notesKey.getState(e.state)!.set.find().length;
    e.view.dispatch(e.state.tr.setMeta(notesKey, [note({})])); expect(count()).toBe(1);
    e.view.dispatch(e.state.tr.insertText("Far ", 1)); expect(count()).toBe(1); expect(e.state.doc.textBetween(...whereIs(e.state, note({}))!)).toBe("teh");
    const [from] = whereIs(e.state, note({}))!; e.view.dispatch(e.state.tr.insertText("X", from + 1)); expect(count()).toBe(0); expect(JSON.stringify(e.getJSON())).not.toContain("noted");
  });
  it("offers links for named pages, once each, but not for ones already linked", () => {
    const e = write(p(t("Oru met Sela. Sela left for the Ember Reach."), m("o", "Oru")));
    expect(unlinked(e.state.doc, [{ id: "o", names: ["Oru"] }, { id: "s", names: ["Sela"] }, { id: "r", names: ["Ember Reach"] }, { id: "me", names: ["left"] }], "me").map((u) => u.text)).toEqual(["Sela", "Ember Reach"]);
  });
});

const ok = (v: unknown) => new Response(JSON.stringify(v)), status = { model: "claude-opus-5-6", limit: 10, ready: true, spent: 0 };
function desk(answers: Record<string, (body: Record<string, unknown>) => unknown>, editing = true) {
  const asked: string[] = [], timers = new Set<() => void>();
  const d = new EditorDesk(editing, { fetch: async (url, init) => { const job = /assistant\/(\w+)/.exec(url)![1]; asked.push(job); const r = answers[job]?.(init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {}) ?? (job === "status" ? status : job === "notes" ? { notes: [], titles: {} } : {}); return r instanceof Response ? r : ok(r); }, wait: (f) => { timers.add(f); return f; }, stopWaiting: (f) => { timers.delete(f as unknown as () => void); }, remember: () => {} });
  const rest = async () => { for (let i = 0; i < 5; i++) { const now = [...timers]; timers.clear(); now.forEach((f) => f()); await new Promise((r) => setTimeout(r)); } };
  return { d, asked, rest };
}
const text = (o: Partial<OpenText> = {}): OpenText => ({ id: "a", title: () => "A", flush: async () => true, auto: true, apply: () => true, show: () => {}, unlinked: () => [], link: () => {}, facts: () => ({ empty: [], linked: [] }), ...o });

describe("the editor's desk", () => {
  it("reads nothing while writing, and starts when editing is turned on", async () => {
    const { d, asked, rest } = desk({ proofread: () => ({ notes: [note({})], left: 0 }) }, false); d.open(text()); d.typed("a"); await rest(); expect(asked).toEqual([]);
    d.setEditing(true); await rest(); expect(asked).toContain("proofread"); expect(d.state.notes.a).toHaveLength(1);
  });
  it("leaves brainstorms alone, saves before reading, and stops where saving fails", async () => {
    const a = desk({}); a.d.open(text({ auto: false })); await a.rest(); expect(a.asked).not.toContain("proofread");
    const b = desk({}), flush = vi.fn(async () => false); b.d.open(text({ flush })); await b.rest(); expect(flush).toHaveBeenCalled(); expect(b.asked).not.toContain("proofread");
  });
  it("sends nothing without a key", async () => { const { d, asked, rest } = desk({ status: () => ({ ...status, ready: false }) }); d.open(text()); await rest(); expect(asked).toEqual(["status", "notes"]); });
  it("applies, dismisses, and brings a note back when that couldn't be kept", async () => {
    const settled: unknown[] = [], { d, rest } = desk({ notes: () => ({ notes: [note({}), note({ id: "n2" })], titles: {} }), proofread: () => ({ notes: [note({}), note({ id: "n2" })], left: 0 }), settle: (b) => { settled.push(b); return b.id === "n2" ? new Response("{}", { status: 500 }) : { ok: true }; } });
    d.open(text()); await rest(); expect(d.apply(note({}))).toBe(true); await rest(); expect(settled).toEqual([{ id: "n1", status: "applied" }]);
    await d.dismiss(note({ id: "n2" })); expect(d.state.notes.a.map((n) => n.id)).toEqual(["n2"]); expect(d.state.error).toBeTruthy();
  });
  it("catches up on the story before a close read, and stops if nothing gets shorter", async () => {
    let left = 9; const { d, asked } = desk({ remember: () => ({ left: (left = Math.max(0, left - 4)) }), check: () => ({ notes: [note({ kind: "contradiction" })], overall: "Strong." }) }); d.open(text());
    expect(await d.check("a")).toBe(1); expect(asked.filter((x) => x === "remember")).toHaveLength(3); expect(d.state.overall.a).toBe("Strong."); expect(d.state.job).toBeNull();
    const s = desk({ remember: () => ({ left: 5 }), check: () => ({ notes: [], overall: "" }) }); s.d.open(text()); await s.d.check("a"); expect(s.asked.filter((x) => x === "remember")).toHaveLength(2);
  });
  it("says what went wrong in the server's words", async () => { const { d } = desk({ remember: () => new Response(JSON.stringify({ error: { message: "The limit is reached." } }), { status: 402 }) }); d.open(text()); expect(await d.check("a")).toBeNull(); expect(d.state.error).toBe("The limit is reached."); });
});

describe("asking", () => {
  const lines = (...l: object[]) => new Response(l.map((x) => JSON.stringify(x)).join("\n") + "\n");
  it("puts an answer together and carries it into the next question", async () => {
    const sent: { history: unknown[] }[] = [], a = new Asker(async (_u, i) => { sent.push(JSON.parse(String(i!.body)) as { history: unknown[] }); return lines({ type: "step", text: "Looking" }, { type: "page", ref: "1a2b3c4d", id: "x", title: "Oru" }, { type: "text", text: "Oru " }, { type: "text", text: "[[1a2b3c4d]]" }, { type: "done", cost: 5 }); });
    await a.ask("Who?"); expect(a.state[0]).toMatchObject({ answer: "Oru [[1a2b3c4d]]", cost: 5, running: false, error: null }); await a.ask("And?"); expect(sent[1].history).toEqual([{ question: "Who?", answer: "Oru [[1a2b3c4d]]" }]);
  });
  it("says so when an answer is cut off", async () => { const a = new Asker(async () => lines({ type: "text", text: "Half" })); await a.ask("Who?"); expect(a.state[0].error).toContain("cut off"); });
});

it("asks about gaps, links or the page itself, the same way for the same number", () => {
  const all = Array.from({ length: 60 }, (_, i) => questionFor({ title: "Oru", empty: ["Birthplace"], linked: ["Sela"] }, i));
  expect(new Set(all).size).toBeGreaterThan(8); expect(all.some((q) => q.startsWith("Birthplace:"))).toBe(true); expect(all.some((q) => q.includes("Sela"))).toBe(true); expect(questionFor({ title: "", empty: [], linked: [] }, 3)).toContain("this"); expect(all[3]).toBe(questionFor({ title: "Oru", empty: ["Birthplace"], linked: ["Sela"] }, 3));
});
