import type { Doc } from "./doc";
import { toMarkdown } from "./markdown";
import { handbookPaper, manuscriptPaper, pagePaper, scriptPaper, type Chapter, type Pics, type Section } from "./papers";
import type { Measure, Paper, SheetSize } from "./print";
import type { ScriptMode } from "./work";

/** A piece or page gathered up to leave the site, before it's a PDF, a Word file or plain text. */
export type Material = { title: string; byline: string } & (
  | { kind: "manuscript"; words: number; chapters: Chapter[] } | { kind: "script"; mode: ScriptMode; note: string; scripts: { title: string; doc: Doc | null }[] }
  | { kind: "handbook"; subtitle: string; image: string | null; chapters: Section[] } | { kind: "page"; section: Section }
);
export function toPaper(m: Material, o: { size: SheetSize; pics: Pics; measure?: Measure }): Paper {
  const base = { title: m.title, byline: m.byline, size: o.size };
  switch (m.kind) {
    case "manuscript": return manuscriptPaper({ ...base, words: m.words, chapters: m.chapters });
    case "script": return scriptPaper({ ...base, mode: m.mode, note: m.note, scripts: m.scripts });
    case "handbook": return handbookPaper({ ...base, subtitle: m.subtitle, image: m.image, chapters: m.chapters, pics: o.pics, measure: o.measure });
    case "page": return pagePaper({ size: o.size, section: m.section, pics: o.pics });
  }
}
/** Every section inside, for finding the pictures they use */
export function* sectionsIn(s: Section): Generator<Section> { yield s; for (const x of [...(s.sections ?? []), ...(s.parts ?? []).flatMap((p) => p.list)]) yield* sectionsIn(x); }
export const sectionsOf = (m: Material): Section[] => (m.kind === "page" ? [...sectionsIn(m.section)] : m.kind === "handbook" ? m.chapters.flatMap((c) => [...sectionsIn(c)]) : []);

const md = (s: Section, level: number): string[] => [
  `${"#".repeat(Math.min(6, level))} ${s.title || "Untitled"}`, s.note ? `*${s.note}*` : "", s.summary ?? "", (s.facts ?? []).map((f) => `- **${f.label}:** ${f.value.replace(/\s*\n\s*/g, " ")}`).join("\n"), toMarkdown(s.body),
  ...(s.sections ?? []).flatMap((x) => md(x, level + 1)), ...(s.parts ?? []).flatMap((p) => (p.list.length ? [`${"#".repeat(Math.min(6, level + 1))} ${p.heading}`, ...p.list.flatMap((x) => md(x, level + 2))] : [])),
];
export function toText(m: Material): string {
  const by = m.byline ? `by ${m.byline}` : "", scenes = (c: Chapter) => c.scenes.map((d) => toMarkdown(d)).filter(Boolean).join("\n\n* * *\n\n");
  const parts = m.kind === "page" ? md(m.section, 1) : m.kind === "handbook" ? [`# ${m.title}`, m.subtitle, by, ...m.chapters.flatMap((c) => md(c, 2))]
    : m.kind === "script" ? [`# ${m.title}`, by, ...m.scripts.flatMap((s) => [m.scripts.length > 1 ? `# ${s.title}` : "", toMarkdown(s.doc)])] : [`# ${m.title}`, by, ...m.chapters.flatMap((c) => [c.title === null ? "" : `## ${c.title || "Untitled chapter"}`, scenes(c)])];
  return `${parts.filter((p) => p.trim()).join("\n\n")}\n`;
}
