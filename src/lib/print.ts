/** Turns blocks of text into pages. Plain code with a measuring function, so it runs in the browser, on the server and in tests. All sizes are in points, 72 to an inch. */
export type Run = { text: string; bold?: boolean; italic?: boolean };
export type Face = "serif" | "mono";
export type TextBlock = {
  kind: "text"; runs: Run[]; face: Face; size: number; /** Height of one line */ lead: number;
  align?: "center" | "right"; /** Pushed in from the margins */ left?: number; right?: number; /** Extra on the first line; negative hangs it */ first?: number;
  /** Space above, dropped at the top of a page */ before?: number; /** Starts a page, this far down it */ newPage?: number;
  /** Stays on the page of whatever follows */ keep?: boolean; /** Spaces count, as in verse */ exact?: boolean;
  /** Speech that runs over a page says who's still talking */ speaker?: string; /** For Word's own outline */ level?: 1 | 2 | 3;
};
export type ImageBlock = { kind: "image"; id: string; width: number; height: number; before?: number; keep?: boolean; newPage?: number };
/** Columns that start on the same line, such as picture beside sound */
export type RowBlock = { kind: "row"; cells: { x: number; width: number; block: TextBlock }[]; before?: number; keep?: boolean; newPage?: number };
export type Block = TextBlock | ImageBlock | RowBlock;
export type Sheet = { width: number; height: number; top: number; bottom: number; left: number; right: number };
export type Paper = { title: string; sheet: Sheet; face: Face; /** Before the page number, top right */ header: string; /** The first page that shows a number */ numbersFrom: number; /** Pages before the count begins */ cover: number; blocks: Block[] };

export type Piece = Run & { x: number; width: number };
export type PlacedLine = { kind: "line"; y: number; lead: number; face: Face; size: number; pieces: Piece[] };
export type Placed = PlacedLine | { kind: "image"; id: string; x: number; y: number; width: number; height: number };
export type Page = { items: Placed[] };
export type Measure = (text: string, font: { face: Face; size: number; bold?: boolean; italic?: boolean }) => number;

/** Every letter of Courier is as wide as every other, so pages of a script can be counted without a font. */
export const monoWidth: Measure = (text, { size }) => [...text].length * size * 0.6;
const sheets = { letter: [612, 792], a4: [595.28, 841.89] } as const;
export type SheetSize = keyof typeof sheets;
export const sheet = (size: SheetSize, margins: Partial<Omit<Sheet, "width" | "height">> = {}): Sheet => ({ width: sheets[size][0], height: sheets[size][1], top: 72, bottom: 72, left: 72, right: 72, ...margins });

/** Breaks runs into lines no wider than they may be. Too long a word is cut rather than lost off the edge. */
export function breakLines(b: TextBlock, width: number, measure: Measure): { x: number; pieces: Piece[]; width: number }[] {
  const lines: { x: number; pieces: Piece[]; width: number }[] = []; let line: Piece[] = [], used = 0, first = true;
  const room = () => width - (first ? b.first ?? 0 : 0), size = (text: string, r: Run) => measure(text, { face: b.face, size: b.size, bold: r.bold, italic: r.italic });
  const end = () => {
    const last = line.at(-1); if (last && !b.exact) { const cut = last.text.replace(/ +$/, ""); if (cut !== last.text) { const w = size(cut, last); used -= last.width - w; last.text = cut; last.width = w; } }
    lines.push({ x: first ? b.first ?? 0 : 0, pieces: line.filter((p) => p.text), width: used }); line = []; used = 0; first = false;
  };
  const add = (text: string, r: Run) => { const last = line.at(-1), w = size(text, r); if (last && Boolean(last.bold) === Boolean(r.bold) && Boolean(last.italic) === Boolean(r.italic)) { last.text += text; const whole = size(last.text, r); used += whole - last.width; last.width = whole; } else { line.push({ text, bold: r.bold, italic: r.italic, x: used, width: w }); used += w; } };
  // A word can change style halfway ("un*likely*"), so words are gathered across runs before they're placed.
  type Bit = { text: string; run: Run }; const words: { bits: Bit[]; space: boolean; stop?: boolean }[] = [];
  for (const run of b.runs) for (const text of run.text.split(/(\n| +)/)) {
    if (!text) continue;
    if (text === "\n") { words.push({ bits: [], space: false, stop: true }); continue; }
    const space = /^ +$/.test(text), last = words.at(-1);
    if (!space && last && !last.space && !last.stop) last.bits.push({ text, run }); else words.push({ bits: [{ text, run }], space });
  }
  for (const w of words) {
    if (w.stop) { end(); continue; }
    if (w.space) { if (line.length || b.exact) add(w.bits[0].text, w.bits[0].run); continue; }
    const wide = w.bits.reduce((n, x) => n + size(x.text, x.run), 0);
    if (line.length && used + wide > room() + 0.01) end();
    if (wide <= room() + 0.01) { for (const x of w.bits) add(x.text, x.run); continue; }
    for (const x of w.bits) for (const ch of x.text) { if (line.length && used + size(ch, x.run) > room()) end(); add(ch, x.run); }
  }
  if (line.length || !lines.length || words.at(-1)?.stop) end();
  return lines;
}

/** The shortest number of lines worth leaving at the foot of a page, or carrying to the next. */
const FEW = 2;
export function layOut(paper: Paper, measure: Measure): Page[] {
  const { sheet: s, blocks } = paper, wide = s.width - s.left - s.right, floor = s.height - s.bottom, pages: Page[] = [{ items: [] }]; let y = s.top;
  const page = () => pages.at(-1)!, turn = () => { pages.push({ items: [] }); y = s.top; }, fresh = () => !page().items.length;
  const place = (b: TextBlock, line: ReturnType<typeof breakLines>[number], at: number, x = s.left + (b.left ?? 0), room = wide - (b.left ?? 0) - (b.right ?? 0)) => {
    const shift = b.align === "center" ? (room - line.width) / 2 : b.align === "right" ? room - line.width : line.x;
    page().items.push({ kind: "line", y: at, lead: b.lead, face: b.face, size: b.size, pieces: line.pieces.map((p) => ({ ...p, x: x + shift + p.x })) });
  };
  const linesOf = (b: TextBlock) => breakLines(b, wide - (b.left ?? 0) - (b.right ?? 0), measure);
  const shape = (b: Block) => {
    if (b.kind === "image") { const fit = Math.min(1, wide / b.width, (floor - s.top) / b.height); return { rows: 1, lead: b.height * fit, width: b.width * fit, lines: [], cells: [] }; }
    if (b.kind === "row") { const cells = b.cells.map((c) => breakLines(c.block, c.width, measure)); return { rows: Math.max(1, ...cells.map((c) => c.length)), lead: Math.max(...b.cells.map((c) => c.block.lead)), width: wide, lines: [], cells }; }
    const lines = linesOf(b); return { rows: lines.length, lead: b.lead, width: wide, lines, cells: [] };
  };
  const shapes = blocks.map(shape);
  /** Everything that has to share a page with the start of this block */
  const needs = (i: number): number => {
    const b = blocks[i], m = shapes[i], least = b.keep ? m.rows : Math.min(m.rows, m.rows <= FEW + 1 ? m.rows : FEW), next = blocks[i + 1];
    return least * m.lead + (b.keep && next && next.newPage === undefined ? (next.before ?? 0) + needs(i + 1) : 0);
  };
  blocks.forEach((b, i) => {
    const m = shapes[i];
    if (b.newPage !== undefined) { if (!fresh()) turn(); y = s.top + b.newPage; } else if (!fresh()) y += b.before ?? 0;
    // Something kept with a long run after it may never fit; then it simply starts a page.
    if (!fresh() && y + needs(i) > floor + 0.01) turn();
    if (b.kind === "image") { page().items.push({ kind: "image", id: b.id, x: s.left + (wide - m.width) / 2, y, width: m.width, height: m.lead }); y += m.lead; return; }
    const put = (n: number) => { if (b.kind === "row") b.cells.forEach((c, k) => { const l = m.cells[k][n]; if (l) place(c.block, l, y, s.left + c.x, c.width); }); else place(b, m.lines[n], y); y += m.lead; };
    for (let n = 0; n < m.rows;) {
      const left = m.rows - n, more = b.kind === "text" && b.speaker ? 1 : 0; let fits = Math.floor((floor - y + 0.01) / m.lead);
      if (fits >= left) { while (n < m.rows) put(n++); break; }
      fits = Math.min(fits - more, left - FEW);
      if (fits < 1 && fresh()) fits = Math.max(1, Math.floor((floor - y) / m.lead));
      if (fits < (n || fresh() ? 1 : FEW)) { turn(); continue; }
      for (let k = 0; k < fits; k++) put(n++);
      if (b.kind === "text" && b.speaker) { const say = (text: string): TextBlock => ({ ...b, runs: [{ text }], left: (b.left ?? 0) + 86.4, right: 0, first: 0, speaker: undefined }); place(say("(MORE)"), linesOf(say("(MORE)"))[0], y); turn(); const cont = say(`${b.speaker} (CONT’D)`); place(cont, linesOf(cont)[0], y); y += b.lead; }
      else turn();
    }
  });
  return pages;
}
