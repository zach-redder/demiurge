import type { Accent } from "@/components/ui/cx";

/** What the editor can point out. */
export const noteKinds = {
  spelling: { label: "Spelling and grammar", accent: "pale" }, contradiction: { label: "Doesn’t match your world", accent: "ember" }, unintroduced: { label: "Not introduced yet", accent: "violet" },
  explained: { label: "Already explained", accent: "teal" }, cut: { label: "Could be cut", accent: "faint" }, voice: { label: "Voice", accent: "brass" }, unclear: { label: "Unclear", accent: "pale" },
} as const satisfies Record<string, { label: string; accent: Accent }>;
export type NoteKind = keyof typeof noteKinds;
export type NoteStatus = "open" | "applied" | "dismissed";
export type EditorNote = { id: string; entryId: string; place: "text" | "summary"; kind: NoteKind; quote: string; before: string; message: string; suggestion: string | null; sources: { id: string; title: string }[] };
/** What one scene does, kept so later scenes and later works can be read against it. */
export type Memory = { summary: string; facts: string[]; learns: { who: string; what: string }[]; introduces: { name: string; explained: boolean }[]; changes: { who: string; how: string }[] };

/** Letters that print differently but mean the same are made alike, one for one, so places stay true. */
export const evenly = (s: string) => s.replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/[\u00a0\s]/g, " ").replace(/[–—]/g, "-");
/** Where a quote stands in a text. With several, the one that follows the same words. */
export function placeOf(text: string, quote: string, before = ""): [number, number] | null {
  const t = evenly(text), q = evenly(quote), b = evenly(before); if (!q.trim()) return null;
  const all: number[] = []; for (let at = t.indexOf(q); at >= 0 && all.length < 200; at = t.indexOf(q, at + 1)) all.push(at);
  if (!all.length) return null;
  const alike = (at: number) => { let n = 0; while (n < b.length && at - 1 - n >= 0 && t[at - 1 - n] === b[b.length - 1 - n]) n++; return n; };
  const best = b ? all.reduce((x, y) => (alike(y) > alike(x) ? y : x)) : all[0];
  return [best, best + q.length];
}

export type Named = { id: string; names: string[] };
const words = (s: string) => [...s.matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, word: m[0] }));
const bare = (w: string) => evenly(w).replace(/'s$/i, "");
/** Finds pages named in a text, whole words only, the longest name first. Capitals must match, so an ordinary word isn't taken for a name. */
export function findNames(text: string, pages: Named[]): { id: string; from: number; to: number; text: string }[] {
  const known = new Map<string, string>(), key = (list: string[]) => list.map(evenly).join(" "); let longest = 1;
  for (const p of pages) for (const n of p.names) { const w = words(n).map((x) => x.word); if (!w.length || w.join("").length < 3 || !/\p{Lu}/u.test(n)) continue; longest = Math.max(longest, Math.min(w.length, 8)); if (!known.has(key(w))) known.set(key(w), p.id); }
  const all = words(text), out: { id: string; from: number; to: number; text: string }[] = [];
  for (let i = 0; i < all.length; i++) for (let n = Math.min(longest, all.length - i); n >= 1; n--) {
    const run = all.slice(i, i + n), last = run.at(-1)!, plain = run.map((x) => x.word), id = known.get(key(plain)) ?? known.get(key([...plain.slice(0, -1), bare(last.word)]));
    if (!id || /[.!?\n]/.test(text.slice(run[0].at, last.at))) continue;
    const to = known.has(key(plain)) ? last.end : last.at + bare(last.word).length;
    out.push({ id, from: run[0].at, to, text: text.slice(run[0].at, to) }); i += n - 1; break;
  }
  return out;
}
/** A short, steady mark for a text, to tell whether it changed. Not for secrets. */
export function markOf(text: string) { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
/** The smallest part of a quote that has to change, so links and styles around it stay. */
export function leastChange(quote: string, suggestion: string) {
  let a = 0, b = 0; const most = Math.min(quote.length, suggestion.length);
  while (a < most && quote[a] === suggestion[a]) a++;
  while (b < most - a && quote[quote.length - 1 - b] === suggestion[suggestion.length - 1 - b]) b++;
  return { from: a, to: quote.length - b, text: suggestion.slice(a, suggestion.length - b) };
}
