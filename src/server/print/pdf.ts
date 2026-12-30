import "server-only";
import { join } from "node:path";
import PDFDocument from "pdfkit";
import { layOut, type Face, type Measure, type Paper } from "@/lib/print";
import type { Shot } from "./pictures";

const fonts = () => join(process.cwd(), "assets", "fonts");
type Style = { face: Face; bold?: boolean; italic?: boolean };
const nameOf = ({ face, bold, italic }: Style) => `${face}${bold ? "-bold" : ""}${italic ? "-italic" : ""}`;
type Glyphs = { _font: { font: { hasGlyphForCodePoint(c: number): boolean } } };

/** A document with its fonts ready. Measuring and drawing share it, so a line breaks exactly where it was measured. */
export function pdfPress() {
  const doc = new PDFDocument({ autoFirstPage: false, bufferPages: true, margin: 0 }), known = new Map<string, boolean>();
  for (const face of ["serif", "mono"]) for (const s of ["", "-bold", "-italic", "-bold-italic"]) doc.registerFont(face + s, join(fonts(), `${face}${s}.ttf`));
  const has = (style: Style, ch: string) => { const key = nameOf(style) + ch; let yes = known.get(key); if (yes === undefined) { doc.font(nameOf(style)); yes = (doc as unknown as Glyphs)._font.font.hasGlyphForCodePoint(ch.codePointAt(0)!); known.set(key, yes); } return yes; };
  /** Letters the typewriter face doesn't have are borrowed from the other one */
  const split = (text: string, style: Style) => {
    if (style.face === "serif" || /^[\x20-\x7e]*$/.test(text)) return [{ text, style }];
    const out: { text: string; style: Style }[] = [];
    for (const ch of text) { const s: Style = has(style, ch) ? style : { ...style, face: "serif" }, last = out.at(-1); if (last?.style.face === s.face) last.text += ch; else out.push({ text: ch, style: s }); }
    return out;
  };
  const measure: Measure = (text, { size, ...style }) => split(text, style).reduce((n, p) => n + doc.font(nameOf(p.style)).fontSize(size).widthOfString(p.text), 0);
  const draw = (text: string, x: number, y: number, size: number, style: Style) => { for (const p of split(text, style)) { doc.font(nameOf(p.style)).fontSize(size); doc.text(p.text, x, y, { lineBreak: false, baseline: "alphabetic" }); x += doc.widthOfString(p.text); } };
  return { doc, measure, draw };
}
export async function toPdf(paper: Paper, pictures: Map<string, Shot>, press = pdfPress()): Promise<Buffer> {
  const { doc, measure, draw } = press, done = new Promise<Buffer>((resolve, reject) => { const parts: Buffer[] = []; doc.on("data", (d: Buffer) => parts.push(d)); doc.on("end", () => resolve(Buffer.concat(parts))); doc.on("error", reject); });
  doc.info.Title = paper.title; doc.info.Creator = "Demiurge"; const { width, height, right } = paper.sheet;
  for (const [i, page] of layOut(paper, measure).entries()) {
    doc.addPage({ size: [width, height], margin: 0 });
    if (i + 1 >= paper.numbersFrom) { const size = paper.face === "mono" ? 12 : 10, style = { face: paper.face }, n = i + 1 - paper.cover, label = paper.header ? `${paper.header} / ${n}` : `${n}.`; draw(label, width - right - measure(label, { ...style, size }), 42, size, style); }
    for (const it of page.items) {
      if (it.kind === "image") { const shot = pictures.get(it.id); if (shot) doc.image(shot.data, it.x, it.y, { width: it.width, height: it.height }); continue; }
      for (const p of it.pieces) if (p.text.trim()) draw(p.text, p.x, it.y + it.lead / 2 + it.size * 0.32, it.size, { face: it.face, bold: p.bold, italic: p.italic });
    }
  }
  doc.end(); return done;
}
