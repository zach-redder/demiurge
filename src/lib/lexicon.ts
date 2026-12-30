/** One line of a word list or phrasebook, before it is a page. */
export type Listed = { title: string; summary: string; facts: Record<string, string> };
type Kind = "word" | "phrase";
const heads: Record<string, string> = {
  word: "title", phrase: "title", term: "title", name: "title", meaning: "summary", translation: "summary", definition: "summary", english: "summary", pronunciation: "sound", sound: "sound", ipa: "sound", said: "sound",
  "part of speech": "speech", speech: "speech", pos: "speech", type: "speech", class: "speech", notes: "notes", note: "notes", "word for word": "literal", literal: "literal", literally: "literal", used: "used", "when it's said": "used", usage: "used",
};
const own: Record<Kind, string[]> = { word: ["title", "summary", "sound", "speech", "notes"], phrase: ["title", "summary", "sound", "literal", "used"] };
const short: Record<string, string> = { n: "noun", v: "verb", vb: "verb", adj: "adjective", adv: "adverb", pron: "pronoun", prep: "preposition", conj: "conjunction", num: "number", part: "particle" };
const key = (s: string) => s.trim().toLowerCase().replaceAll("’", "'");
/** A pronunciation is written between slashes or square brackets. */
const spoken = (s: string) => /^(?:\/([^/]+)\/|\[([^\]]+)\])$/.exec(s.trim())?.slice(1).find(Boolean)?.trim();
const speechOf = (s: string, choices: string[]) => { const k = key(s).replace(/^\(|\)$/g, "").replace(/\.$/, ""), want = short[k] ?? k; return choices.find((c) => key(c) === want); };

/** Splits a line at the first kind of separator it holds. Hyphens count only with a space on each side, so words may have their own. */
function cut(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes("|")) return line.replace(/^\s*\||\|\s*$/g, "").split("|");
  const at = /\s*=\s*|\s+[-–—]\s+|:\s+/.exec(line);
  return at ? [line.slice(0, at.index), line.slice(at.index + at[0].length)] : [line];
}
/** Reads pasted lines such as "skell = ice", "skell /SKEL/ (n.) - ice", or columns copied from a spreadsheet, with or without headings. */
export function readList(text: string, kind: Kind, choices: string[] = []): Listed[] {
  const lines = text.normalize("NFC").split(/\r?\n/).filter((l) => l.trim() && !/^[\s|:-]+$/.test(l)), first = lines.length ? cut(lines[0]).map((c) => heads[key(c)]) : [];
  const columns = first.length > 1 && first.every(Boolean) && first.includes("title") ? first : null;
  return lines.slice(columns ? 1 : 0).flatMap((line) => {
    const cells = cut(line).map((c) => c.trim()), row: Record<string, string> = {}, extra: string[] = [];
    const put = (k: string, v: string) => { if (!v) return; if (!own[kind].includes(k) || row[k]) extra.push(v); else row[k] = v; };
    if (columns) cells.forEach((c, i) => { const k = columns[i]; put(k ?? "", k === "sound" ? spoken(c) ?? c : k === "speech" ? speechOf(c, choices) ?? c : c); });
    else {
      // What stands beside the word itself: how it's said, and what kind of word it is.
      let word = cells[0].replace(/\/[^/]+\/|\[[^\]]+\]/, (m) => { put("sound", spoken(m) ?? ""); return " "; });
      if (kind === "word") word = word.replace(/\(([^)]+)\)\s*$/, (m, inside: string) => { const s = speechOf(inside, choices); if (s) put("speech", s); return s ? " " : m; });
      put("title", word.replace(/\s+/g, " ").trim());
      for (const c of cells.slice(1)) { const said = spoken(c), speech = kind === "word" ? speechOf(c, choices) : undefined; if (said) put("sound", said); else if (speech) put("speech", speech); else if (!row.summary) put("summary", c); else extra.push(c); }
    }
    const { title, summary = "", ...facts } = row, rest = kind === "word" ? "notes" : "used";
    if (extra.length) facts[rest] = [facts[rest], ...extra].filter(Boolean).join(". ");
    return title ? [{ title: title.slice(0, 500), summary: summary.slice(0, 4000), facts }] : [];
  });
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Whether something was typed that this word, its meaning or its facts contain. Marks over letters don't matter. */
export const matches = (q: string, ...texts: (string | null | undefined)[]) => { const all = plain(texts.filter(Boolean).join(" \n ")); return plain(q).split(/\s+/).every((w) => all.includes(w)); };
/** The letter a word is filed under, ignoring marks and any sign before it. */
export const letterOf = (s: string) => /\p{L}/u.exec(plain(s))?.[0].toUpperCase() ?? "#";
const by = new Intl.Collator("en", { sensitivity: "base", numeric: true, ignorePunctuation: true });
export const inOrder = <T>(list: T[], of: (t: T) => string) => list.map((t, i) => ({ t, i, k: of(t) })).sort((a, b) => (!a.k || !b.k ? Number(!a.k) - Number(!b.k) : by.compare(a.k, b.k)) || a.i - b.i).map((x) => x.t);
