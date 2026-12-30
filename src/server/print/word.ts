import "server-only";
import { AlignmentType, BorderStyle, Document, Header, HeadingLevel, ImageRun, LineRuleType, Packer, PageNumber, Paragraph, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType, type FileChild } from "docx";
import type { ImageBlock, Paper, RowBlock, TextBlock } from "@/lib/print";
import type { Shot } from "./pictures";

/** Fonts every copy of Word has, since the file is meant to be edited by someone else */
const faces = { serif: "Times New Roman", mono: "Courier New" };
const twips = (points: number) => Math.round(points * 20), levels = { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 }, aligns = { center: AlignmentType.CENTER, right: AlignmentType.RIGHT };
const none = { style: BorderStyle.NONE, size: 0, color: "auto" }, bare = { top: none, bottom: none, left: none, right: none };
const textRuns = (b: TextBlock) => b.runs.flatMap((r) => r.text.split("\n").map((text, i) => new TextRun({ text, bold: r.bold ?? false, italics: r.italic ?? false, font: faces[b.face], size: b.size * 2, color: "000000", ...(i ? { break: 1 } : {}) })));
const paragraph = (b: TextBlock, plain = false) => new Paragraph({
  children: textRuns(b), alignment: b.align && aligns[b.align], heading: b.level && !plain ? levels[b.level] : undefined, keepNext: b.keep, pageBreakBefore: !plain && b.newPage !== undefined, widowControl: true,
  indent: { left: twips(b.left ?? 0), right: twips(b.right ?? 0), ...((b.first ?? 0) < 0 ? { hanging: twips(-b.first!) } : { firstLine: twips(b.first ?? 0) }) },
  spacing: { before: twips(plain ? 0 : b.newPage ?? b.before ?? 0), after: 0, line: twips(b.lead), lineRule: b.face === "mono" ? LineRuleType.EXACT : LineRuleType.AT_LEAST },
});
const image = (b: ImageBlock, shot: Shot) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: twips(b.before ?? 0) }, pageBreakBefore: b.newPage !== undefined, children: [new ImageRun({ type: shot.type, data: shot.data, transformation: { width: Math.round((b.width * 96) / 72), height: Math.round((b.height * 96) / 72) } })] });
const shapeOf = (b: RowBlock) => b.cells.map((c) => `${c.x}:${c.width}`).join();
function table(rows: RowBlock[]) {
  const cells = rows[0].cells, wide = cells.map((c, i) => twips((cells[i + 1]?.x ?? c.x + c.width) - c.x));
  return new Table({
    layout: TableLayoutType.FIXED, width: { size: wide.reduce((a, b) => a + b, 0), type: WidthType.DXA }, columnWidths: wide, borders: { ...bare, insideHorizontal: none, insideVertical: none },
    rows: rows.map((r) => new TableRow({ children: r.cells.map((c, i) => new TableCell({ borders: bare, width: { size: wide[i], type: WidthType.DXA }, margins: { top: twips(r.before ?? 0), bottom: 0, left: 0, right: i < cells.length - 1 ? twips(8) : 0 }, children: [paragraph(c.block, true)] })) })),
  });
}
const gap = () => new Paragraph({ children: [], spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT } });

/** The same blocks as the PDF. Word decides where its own pages break. */
export async function toWord(paper: Paper, pictures: Map<string, Shot>): Promise<Buffer> {
  const { sheet: s, blocks } = paper, children: FileChild[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "text") children.push(paragraph(b));
    else if (b.kind === "image") { const shot = pictures.get(b.id); if (shot) children.push(image(b, shot)); }
    else { const rows = [b]; while (true) { const next = blocks[i + 1]; if (next?.kind !== "row" || shapeOf(next) !== shapeOf(b)) break; rows.push(next); i++; } if (b.newPage !== undefined) children.push(new Paragraph({ children: [], pageBreakBefore: true })); children.push(table(rows), gap()); }
  }
  const label = new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ font: faces[paper.face], size: paper.face === "mono" ? 24 : 20, children: [paper.header ? `${paper.header} / ` : "", PageNumber.CURRENT, paper.header ? "" : "."] })] });
  return Packer.toBuffer(new Document({
    title: paper.title, creator: "Demiurge",
    sections: [{ properties: { titlePage: true, page: { size: { width: twips(s.width), height: twips(s.height) }, margin: { top: twips(s.top), bottom: twips(s.bottom), left: twips(s.left), right: twips(s.right), header: twips(36) }, pageNumbers: { start: 1 - paper.cover } } }, headers: { default: new Header({ children: [label] }), first: new Header({ children: [new Paragraph("")] }) }, children }],
  }));
}
