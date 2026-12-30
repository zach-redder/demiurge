import { plainText, type Doc } from "./doc";
import { monoWidth, layOut, sheet, type Block, type ImageBlock, type Paper, type Run, type SheetSize, type TextBlock } from "./print";
import type { LineKind, ScriptMode } from "./work";

/** What a page says about itself: a label and its value, already in words. */
export type Fact = { label: string; value: string };
export type Pic = { width: number; height: number };
export type Pics = ReadonlyMap<string, Pic>;
const INCH = 72;
type Look = Pick<TextBlock, "face" | "size" | "lead">;
const reading: Look = { face: "serif", size: 11, lead: 16 }, draft: Look = { face: "serif", size: 12, lead: 24 }, typed: Look = { face: "mono", size: 12, lead: 12 };
const say = (look: Look, text: string | Run[], more: Partial<TextBlock> = {}): TextBlock => ({ kind: "text", ...look, runs: typeof text === "string" ? [{ text }] : text, ...more });
const upper = (runs: Run[]) => runs.map((r) => ({ ...r, text: r.text.toUpperCase() }));

export const runsOf = (nodes: Doc[] | undefined, all: Partial<Run> = {}): Run[] => (nodes ?? []).flatMap((n): Run[] => {
  if (n.type === "hardBreak") return [{ text: "\n" }];
  const text = n.type === "text" ? n.text ?? "" : plainText({ type: "paragraph", content: [n] }), has = (t: string) => n.marks?.some((m) => m.type === t);
  return text ? [{ text: text.replace(/\t/g, "    "), ...all, ...(has("bold") ? { bold: true } : {}), ...(has("italic") ? { italic: true } : {}) }] : [];
});
export function picture(id: unknown, pics: Pics, widest = 6.5 * INCH, tallest = 4.5 * INCH): ImageBlock[] {
  const p = typeof id === "string" ? pics.get(id) : undefined; if (!p) return [];
  const fit = Math.min(widest / p.width, tallest / p.height, 1); return [{ kind: "image", id: id as string, width: p.width * fit, height: p.height * fit, before: 12 }];
}

/** A page's text. In a manuscript, paragraphs are indented; elsewhere they're spaced apart. */
export function proseBlocks(doc: Doc | null | undefined, o: { look?: "reading" | "draft"; pics?: Pics; /** Largest heading in the text sits this far below the title */ under?: number } = {}): Block[] {
  const look = o.look === "draft" ? draft : reading, pics = o.pics ?? new Map(), ms = o.look === "draft", gap = ms ? 0 : 8;
  const out = (n: Doc, left = 0, all: Partial<Run> = {}): Block[] => {
    const kids = (by = 0, more = all) => (n.content ?? []).flatMap((c) => out(c, left + by, more));
    /** A list item hangs its first line on its mark */
    const items = (mark: (item: Doc, i: number) => string) => (n.content ?? []).flatMap((item, i) => {
      const inside = (item.content ?? []).flatMap((c) => out(c, left + 18, all)), [head, ...rest] = inside;
      return head?.kind === "text" ? [{ ...head, first: -18, before: ms ? 0 : 3, runs: [{ text: `${mark(item, i)}  ` }, ...head.runs] }, ...rest] : [say(look, mark(item, i), { left }), ...inside];
    });
    switch (n.type) {
      case "paragraph": { const runs = runsOf(n.content, all); return [say(look, runs, { left, before: gap, first: ms ? INCH / 2 : 0 })]; }
      case "heading": { const level = Math.min(3, Number(n.attrs?.level ?? 1) + (o.under ?? 1)) as 1 | 2 | 3; return [say(ms ? look : { face: "serif", size: [18, 14, 12][level - 1], lead: [24, 19, 16][level - 1] }, runsOf(n.content, { bold: true }), { left, before: ms ? 24 : 18, keep: true, level, align: ms ? "center" : undefined })]; }
      case "bulletList": return items(() => "•"); case "orderedList": return items((_, i) => `${Number(n.attrs?.start ?? 1) + i}.`); case "taskList": return items((item) => (item.attrs?.checked ? "[x]" : "[ ]"));
      case "blockquote": case "callout": return kids(24, n.type === "blockquote" ? { ...all, italic: true } : all);
      case "codeBlock": return [say({ face: "mono", size: 9, lead: 12 }, plainText(n), { left: left + 12, before: 8, exact: true })];
      case "horizontalRule": return [say(look, ms ? "#" : "*  *  *", { align: "center", before: ms ? 0 : 12 })];
      case "detailsSummary": return [say(look, runsOf(n.content, { bold: true }), { left, before: gap, keep: true })];
      case "image": return [...picture(n.attrs?.assetId, pics), ...(n.attrs?.caption && pics.has(String(n.attrs.assetId)) ? [say({ face: "serif", size: 9, lead: 13 }, String(n.attrs.caption), { align: "center", before: 4 })] : [])];
      case "gallery": return (Array.isArray(n.attrs?.assetIds) ? n.attrs.assetIds : []).flatMap((id) => picture(id, pics));
      case "video": return [say(look, String(n.attrs?.url ?? ""), { left, before: gap })];
      case "table": {
        const rows = n.content ?? [], many = Math.max(1, ...rows.map((r) => r.content?.length ?? 0)), each = (6.5 * INCH - 12 * (many - 1)) / many;
        return rows.map((r): Block => ({ kind: "row", before: 6, cells: (r.content ?? []).map((c, i) => ({ x: i * (each + 12), width: each, block: say({ face: "serif", size: 10, lead: 14 }, plainText(c), {}) })).map((c, i) => (r.content![i].type === "tableHeader" ? { ...c, block: { ...c.block, runs: c.block.runs.map((x) => ({ ...x, bold: true })) } } : c)) }));
      }
      case "line": case "cue": return scriptBlocks({ type: "doc", content: [n] });
      case "audio": case "entryCard": return [];
      default: return kids();
    }
  };
  return (doc?.content ?? []).flatMap((n) => out(n));
}

/** Where each kind of line goes on a script page: insets from the margins, in inches */
const seats: Partial<Record<LineKind, Partial<TextBlock>>> = {
  heading: { before: 24, keep: true, level: 2 }, action: { before: 12 }, character: { before: 12, left: 2.2 * INCH, keep: true }, parenthetical: { left: 1.6 * INCH, right: 2 * INCH, keep: true }, dialogue: { left: INCH, right: 1.5 * INCH }, transition: { before: 12, align: "right" },
};
export function scriptBlocks(doc: Doc | null | undefined): Block[] {
  let who = "", page = 0, panel = 0; const out: Block[] = [], lines = doc?.content ?? [];
  for (const [i, n] of lines.entries()) {
    if (n.type === "cue") {
      const half = 3 * INCH, [a, b] = (n.content ?? []).map((c) => say(typed, runsOf(c.content)));
      if (plainText(n).trim()) out.push({ kind: "row", before: 12, cells: [...(a ? [{ x: 0, width: half - 12, block: a }] : []), ...(b ? [{ x: half + 12, width: half, block: b }] : [])] });
      continue;
    }
    if (n.type !== "line") { out.push(...proseBlocks({ type: "doc", content: [n] })); continue; }
    const kind = (n.attrs?.kind ?? "text") as LineKind, runs = runsOf(n.content), empty = !runs.some((r) => r.text.trim());
    if (kind === "text") { out.push(say(reading, runs.length ? runs : "", { exact: true })); continue; }
    if (kind === "lyric") { out.push(say(reading, runs.length ? runs : "")); continue; }
    if (empty && kind !== "page" && kind !== "panel") continue;
    if (kind === "section") { out.push(say(reading, runs.map((r) => ({ ...r, bold: true })), { before: 16, keep: true, level: 2 })); continue; }
    if (kind === "page") { panel = 0; page++; out.push(say(typed, [{ text: `PAGE ${page}`, bold: true }, ...(empty ? [] : [{ text: "  " }, ...runs])], { before: 24, keep: true, level: 2 })); continue; }
    if (kind === "panel") { panel++; out.push(say(typed, [{ text: `Panel ${panel}. `, bold: true }, ...runs], { before: 12 })); continue; }
    if (kind === "caption" || kind === "sound") { out.push(say(typed, [{ text: kind === "sound" ? "SFX: " : "CAPTION: " }, ...(kind === "sound" ? upper(runs) : runs)], { before: 12, left: INCH, right: INCH })); continue; }
    if (kind === "character") who = plainText(n).trim().toUpperCase();
    const said = kind === "parenthetical" ? [{ text: "(" }, ...runs.map((r, k) => ({ ...r, text: r.text.replace(k ? /$^/ : /^\(/, "").replace(k === runs.length - 1 ? /\)$/ : /$^/, "") })), { text: ")" }] : kind === "dialogue" ? runs : kind === "action" ? runs : upper(runs);
    // A name with nothing said yet has nothing to stay with
    const alone = kind === "character" && !lines.slice(i + 1).find((x) => plainText(x).trim());
    out.push(say(typed, kind === "heading" ? said.map((r) => ({ ...r, bold: true })) : said, { ...seats[kind], ...(alone ? { keep: false } : {}), ...(kind === "dialogue" && who ? { speaker: who.replace(/\s*\(.*\)$/, "") } : {}) }));
  }
  return out;
}
const onPaper = (mode: ScriptMode) => mode === "screenplay" || mode === "comic" || mode === "columns";
/** How many pages a script fills, counted the way it's printed. One page of a screenplay is about a minute on screen. */
export const scriptPages = (doc: Doc | null, mode: ScriptMode) => (onPaper(mode) && doc && plainText(doc).trim() ? layOut({ title: "", header: "", numbersFrom: 2, cover: 0, face: "mono", sheet: sheet("letter", { left: 1.5 * INCH }), blocks: scriptBlocks(doc) }, monoWidth).length : 0);

type Cover = { title: string; byline: string; size: SheetSize };
const newPage = (blocks: Block[], down = 0): Block[] => (blocks.length ? [{ ...blocks[0], newPage: down }, ...blocks.slice(1)] : []);

export function scriptPaper(o: Cover & { mode: ScriptMode; note: string; /** One draft, or every episode */ scripts: { title: string; doc: Doc | null }[] }): Paper {
  const mono = onPaper(o.mode), look = mono ? typed : reading, many = o.scripts.length > 1;
  const front = [say(look, o.title.toUpperCase(), { align: "center", newPage: 3 * INCH }), ...(o.note ? [say(look, o.note, { align: "center", before: 24 })] : []), ...(o.byline ? [say(look, "by", { align: "center", before: 24 }), say(look, o.byline, { align: "center", before: 12 })] : [])];
  // A poem or a lyric is a page or two. It gets its title on the same page, not a cover.
  const small = [say({ face: "serif", size: 18, lead: 24 }, o.title, { level: 1 }), ...(o.byline ? [say(reading, o.byline, { before: 4 })] : []), say(reading, "")];
  const scripts = o.scripts.flatMap((s, i) => { const body = scriptBlocks(s.doc), all = many ? [say(look, [{ text: s.title, bold: true }], { align: "center", keep: true, level: 1 }), ...body] : body; return mono || i ? newPage(all) : all; });
  return { title: o.title, face: look.face, sheet: sheet(o.size, mono ? { left: 1.5 * INCH } : { left: 1.25 * INCH, right: 1.25 * INCH }), header: mono ? "" : o.title, cover: mono ? 1 : 0, numbersFrom: mono ? 3 : 2, blocks: [...(mono ? front : small), ...scripts] };
}

export type Chapter = { title: string | null; scenes: (Doc | null)[] };
/** The way editors ask for it: 12 point, double spaced, inch margins, a name and number on every page after the first. */
export function manuscriptPaper(o: Cover & { words: number; chapters: Chapter[] }): Paper {
  const round = o.words < 1000 ? Math.ceil(o.words / 10) * 10 : o.words < 15000 ? Math.round(o.words / 100) * 100 : Math.round(o.words / 1000) * 1000, short = o.title.length > 40 ? `${o.title.slice(0, 38).trimEnd()}…` : o.title, single: Look = { ...draft, lead: 16 };
  const blocks: Block[] = [{ kind: "row", cells: [{ x: 0, width: 3.5 * INCH, block: say(single, o.byline) }, { x: 3.5 * INCH, width: 3 * INCH, block: say(single, `About ${round.toLocaleString("en")} words`, { align: "right" }) }] }, say(draft, [{ text: o.title, bold: true }], { align: "center", before: 2.5 * INCH, level: 1 }), ...(o.byline ? [say(draft, `by ${o.byline}`, { align: "center" })] : [])];
  const named = o.chapters.some((c) => c.title !== null);
  o.chapters.forEach((c, i) => {
    const scenes = c.scenes.map((d) => proseBlocks(d, { look: "draft" })).filter((b) => b.length), text = scenes.flatMap((b, k) => (k ? [say(draft, "#", { align: "center", keep: true }), ...b] : b));
    if (!text.length && c.title === null) return;
    if (c.title !== null) blocks.push(...newPage([say(draft, [{ text: c.title || "Untitled chapter", bold: true }], { align: "center", keep: text.length > 0, level: 2 }), ...text], 2 * INCH));
    else blocks.push(...(i && named ? newPage(text) : text.map((b, k) => (k ? b : { ...b, before: 24 }))));
  });
  return { title: o.title, face: "serif", sheet: sheet(o.size), header: [o.byline.split(/\s+/).at(-1), short].filter(Boolean).join(" / "), cover: 0, numbersFrom: 2, blocks };
}

export type Section = { title: string; summary?: string; note?: string; image?: string | null; facts?: Fact[]; body?: Doc | null; /** Several of a kind, such as the cards of a set */ parts?: { heading: string; list: Section[] }[]; sections?: Section[] };
const factBlocks = (facts: Fact[] = []): Block[] => facts.map((f, i) => ({ kind: "row", before: i ? 3 : 8, keep: facts.length <= 12 && i < facts.length - 1, cells: [{ x: 0, width: 1.5 * INCH, block: say({ face: "serif", size: 10, lead: 14 }, f.label, {}) }, { x: 1.6 * INCH, width: 4.9 * INCH, block: say({ face: "serif", size: 10, lead: 14 }, f.value) }] }));
const heading = (text: string, level: 1 | 2 | 3, before = 20): TextBlock => say({ face: "serif", size: [22, 15, 12][level - 1], lead: [28, 20, 16][level - 1] }, [{ text, bold: true }], { keep: true, level, before });
function sectionBlocks(s: Section, level: 1 | 2 | 3, pics: Pics): Block[] {
  const next = Math.min(3, level + 1) as 1 | 2 | 3, inside: Block[] = [
    ...(s.note ? [say(reading, [{ text: s.note, italic: true }], { before: 6 })] : []), ...picture(s.image, pics, 6.5 * INCH, level === 1 ? 4 * INCH : 2.5 * INCH), ...(s.summary ? [say(reading, [{ text: s.summary, italic: level === 1 }], { before: 6 })] : []),
    ...factBlocks(s.facts), ...proseBlocks(s.body, { pics, under: level }), ...(s.sections ?? []).flatMap((x) => sectionBlocks(x, next, pics)), ...(s.parts ?? []).flatMap((p) => (p.list.length ? [heading(p.heading, next, 26), ...p.list.flatMap((x) => sectionBlocks(x, 3, pics))] : [])),
  ];
  return [{ ...heading(s.title || "Untitled", level), keep: inside.length > 0 }, ...inside];
}
/** One page of the world, or a design document. */
export const pagePaper = (o: { size: SheetSize; section: Section; pics: Pics }): Paper => ({ title: o.section.title, face: "serif", sheet: sheet(o.size), header: o.section.title, cover: 0, numbersFrom: 2, blocks: sectionBlocks(o.section, 1, o.pics) });

/** Built from pages as they are now: a cover, what's inside and where, then each page on a page of its own. */
export function handbookPaper(o: Cover & { subtitle: string; image: string | null; chapters: Section[]; pics: Pics; /** Leave out for Word, which breaks pages its own way */ measure?: Parameters<typeof layOut>[1] }): Paper {
  const front: Block[] = [say({ face: "serif", size: 30, lead: 38 }, [{ text: o.title, bold: true }], { align: "center", newPage: o.image && o.pics.has(o.image) ? INCH : 2.5 * INCH, level: 1 }), ...(o.subtitle ? [say({ face: "serif", size: 14, lead: 20 }, o.subtitle, { align: "center", before: 8 })] : []), ...picture(o.image, o.pics, 5 * INCH, 5 * INCH).map((p) => ({ ...p, before: 30 })), ...(o.byline ? [say(reading, o.byline, { align: "center", before: 30 })] : [])];
  const chapters = o.chapters.map((c) => newPage(sectionBlocks(c, 1, o.pics)));
  const contents = (at: number[]) => newPage([{ ...heading("Contents", 1, 0), level: undefined }, ...o.chapters.map((c, i): Block => ({ kind: "row", before: i ? 4 : 12, cells: [{ x: 0, width: 5.5 * INCH, block: say(reading, c.title || "Untitled") }, ...(at.length ? [{ x: 5.7 * INCH, width: 0.8 * INCH, block: say(reading, String(at[i]), { align: "right" }) }] : [])] }))]);
  const paper = (at: number[]): Paper => ({ title: o.title, face: "serif", sheet: sheet(o.size), header: o.title, cover: 1, numbersFrom: 2, blocks: [...front, ...contents(at), ...chapters.flat()] });
  if (!o.measure) return paper([]);
  // Every chapter starts a page, so each one's length says where the next begins.
  const long = (blocks: Block[]) => layOut({ ...paper([]), blocks }, o.measure!).length, start = 1 + long(contents(o.chapters.map(() => 999)));
  let n = start; return paper(chapters.map((c) => { const at = n; n += long(c); return at; }));
}
