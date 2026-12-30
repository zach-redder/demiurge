/** Names made on this computer, in the manner of names the owner already gave. Nothing here knows any world; it only learns from what it's handed. */
export type Rooted = { title: string; meaning: string };
export type NameIdea = { name: string; /** What it's made of, when it's made of words with meanings */ from?: Rooted[]; /** A name so close that readers may mix them up */ near?: string };

const strip = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const plainName = (s: string) => strip(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const capital = (s: string) => s.replace(/^(\P{L}*)(\p{L})/u, (_, a: string, b: string) => a + b.toUpperCase());

/** The same choices for the same seed, so "more like these" can be repeated in a test. */
export function random(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** How many letters must change to turn one into the other. Swapping two neighbors counts once. */
export function distance(a: string, b: string) {
  const x = [...a], y = [...b]; let older: number[] = [], last = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const now = [i];
    for (let j = 1; j <= y.length; j++) {
      now[j] = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + Number(x[i - 1] !== y[j - 1]));
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) now[j] = Math.min(now[j], older[j - 2] + 1);
    }
    older = last; last = now;
  }
  return last[y.length];
}
/** The existing name this one repeats, or could be mistaken for. */
export function clashWith(name: string, existing: Iterable<string>): { kind: "same" | "near"; name: string } | null {
  const mine = plainName(name); if (!mine) return null;
  let near: string | null = null;
  for (const e of existing) {
    const other = plainName(e); if (!other) continue;
    if (other === mine) return { kind: "same", name: e };
    const length = Math.min(mine.length, other.length), room = length >= 9 ? 2 : length >= 4 ? 1 : 0;
    if (!near && room && Math.abs(mine.length - other.length) <= room && distance(mine, other) <= room) near = e;
  }
  return near ? { kind: "near", name: near } : null;
}

const PARTICLES = new Set(["of", "the", "and", "in", "on", "at", "to", "for", "de", "la", "le", "von", "van", "da", "di", "du", "a", "an"]);
const NUMERAL = /^(?:\d+|[ivxlc]+)$/i, START = "\u0002", END = "\u0003";
type Piece = { keep: string } | { slot: true };
export type NameModel = { words: string[]; shapes: { pieces: Piece[]; join: string[] }[]; order: number; next: Map<string, Map<string, number>>; min: number; max: number; run: number };
const cluster = (w: string) => Math.max(0, ...(strip(w).match(/[^aeiouy'’\-]+/g) ?? []).map((c) => c.length));

/** Learns letter patterns from the names, and the shapes they come in, such as "New X" or "X Station". */
export function learn(names: string[]): NameModel {
  const split = names.map((n) => n.normalize("NFC").trim().split(/(\s+|-)/)).filter((p) => p[0]), seen = new Map<string, number>();
  for (const parts of split) for (const w of new Set(parts.filter((_, i) => i % 2 === 0).map(strip))) seen.set(w, (seen.get(w) ?? 0) + 1);
  const fixed = (w: string) => PARTICLES.has(strip(w)) || NUMERAL.test(w) || (split.length > 2 && (seen.get(strip(w)) ?? 0) > 1);
  const words: string[] = [], shapes: NameModel["shapes"] = [];
  for (const parts of split) {
    const own = parts.filter((_, i) => i % 2 === 0), join = parts.filter((_, i) => i % 2 === 1), pieces = own.map((w): Piece => (fixed(w) ? { keep: w } : { slot: true }));
    own.forEach((w) => { if (!fixed(w) && /\p{L}{2}/u.test(w)) words.push(w.toLowerCase().replace(/[^\p{L}\p{M}'’]/gu, "")); });
    if (pieces.some((p) => "slot" in p) && pieces.length <= 4) shapes.push({ pieces, join });
  }
  const order = words.length >= 60 ? 3 : 2, next: NameModel["next"] = new Map();
  for (const w of words) {
    const s = [...START.repeat(order), ...w, END];
    for (let i = order; i < s.length; i++) for (let k = 1; k <= order; k++) { const key = s.slice(i - k, i).join(""), row = next.get(key) ?? next.set(key, new Map()).get(key)!; row.set(s[i], (row.get(s[i]) ?? 0) + 1); }
  }
  const sizes = words.map((w) => w.length);
  return { words, shapes, order, next, min: Math.max(2, Math.min(...sizes, 99) - 1), max: Math.max(...sizes, 0) + 2, run: Math.max(2, ...words.map(cluster)) };
}

function pickFrom(row: Map<string, number>, r: () => number) { let n = r() * [...row.values()].reduce((a, b) => a + b, 0); for (const [c, w] of row) if ((n -= w) <= 0) return c; return [...row.keys()].at(-1)!; }
function word(m: NameModel, r: () => number, start = ""): string | null {
  const s = [...START.repeat(m.order), ...start.toLowerCase()];
  while (s.length - m.order <= m.max) {
    let row: Map<string, number> | undefined;
    // Now and then a shorter memory is used, which is where new combinations come from.
    for (let k = r() < 0.25 ? m.order - 1 : m.order; k >= 1 && !row; k--) row = m.next.get(s.slice(-k).join(""));
    if (!row) return null;
    const c = pickFrom(row, r); if (c === END) break; s.push(c);
  }
  const w = s.slice(m.order).join("");
  return w.length < m.min || w.length > m.max || cluster(w) > m.run || /(.)\1\1/u.test(w) || !/[aeiouy\u0080-\uffff]/i.test(strip(w)) ? null : w;
}

export type NameWish = { count?: number; seed?: number; start?: string; /** Names already taken, anywhere in the world */ taken?: string[] };
/** New names in the same manner. Fewer come back when the examples allow no more. */
export function likeThese(names: string[], { count = 12, seed = 1, start = "", taken = [] }: NameWish = {}): NameIdea[] {
  const m = learn(names), r = random(seed), all = [...new Set([...taken, ...names])], out: NameIdea[] = [], known = new Set([...all.map(plainName), ...m.words.map(strip)]);
  if (m.words.length < 3) return [];
  for (let tries = 0; tries < count * 80 && out.length < count; tries++) {
    const shape = m.shapes.length ? m.shapes[Math.floor(r() * m.shapes.length)] : { pieces: [{ slot: true } as Piece], join: [] }; let ok = true, first = true;
    const name = shape.pieces.map((p, i) => {
      if ("keep" in p) return p.keep + (shape.join[i] ?? "");
      const w = word(m, r, first ? start : ""); first = false;
      if (!w || known.has(strip(w))) { ok = false; return ""; }
      return capital(w) + (shape.join[i] ?? "");
    }).join("");
    if (!ok || known.has(plainName(name))) continue;
    known.add(plainName(name)); const near = clashWith(name, all); out.push({ name, ...(near ? { near: near.name } : {}) });
  }
  // Clear names first, the easily confused ones last.
  return out.sort((a, b) => Number(Boolean(a.near)) - Number(Boolean(b.near)));
}

const vowel = (c: string) => /[aeiouy]/.test(strip(c));
/** Two words as one: a doubled letter or two vowels where they meet become one. */
export function join(a: string, b: string) {
  const x = a.toLowerCase().replace(/[^\p{L}\p{M}'’]/gu, ""), y = b.toLowerCase().replace(/[^\p{L}\p{M}'’]/gu, ""), end = x.at(-1) ?? "", begin = y[0] ?? "";
  return capital(end === begin || (vowel(end) && vowel(begin)) ? x.slice(0, -1) + y : x + y);
}
/** Names built from words of a language, each with what it means. A wish such as "ice" prefers words that mean it. */
export function fromWords(words: Rooted[], { count = 12, seed = 1, about = "", start = "", taken = [] }: NameWish & { about?: string } = {}): NameIdea[] {
  const use = words.filter((w) => /^\S{1,14}$/.test(w.title.trim()) && w.meaning.trim()), wish = strip(about).split(/[^\p{L}]+/u).filter((x) => x.length > 2), r = random(seed);
  const fits = (w: Rooted) => wish.some((x) => strip(w.meaning).split(/[^\p{L}]+/u).some((y) => y === x || (y.length > 3 && x.length > 3 && (y.startsWith(x) || x.startsWith(y)))));
  const wanted = use.filter(fits), heads = wanted.length ? wanted : use, out: NameIdea[] = [], known = new Set(taken.map(plainName));
  if (use.length < 2) return [];
  for (let tries = 0; tries < count * 40 && out.length < count; tries++) {
    const one = heads[Math.floor(r() * heads.length)], two = use[Math.floor(r() * use.length)]; if (one === two) continue;
    const pair = r() < 0.5 ? [one, two] : [two, one], name = join(pair[0].title.trim(), pair[1].title.trim());
    if (name.length > 13 || known.has(plainName(name)) || (start && !strip(name).startsWith(strip(start)))) continue;
    known.add(plainName(name)); const near = clashWith(name, taken); out.push({ name, from: pair.map((p) => ({ title: p.title, meaning: p.meaning })), ...(near ? { near: near.name } : {}) });
  }
  return out;
}
