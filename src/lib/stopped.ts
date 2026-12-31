/** Where the writing stopped, from what a save changed. */

/** The end of the last change, as a place in the new text. Null when nothing changed. */
export function stoppedAt(before: string, after: string): number | null {
  if (before === after) return null;
  const most = Math.min(before.length, after.length); let start = 0, end = 0;
  while (start < most && before[start] === after[start]) start++;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  const stop = after.length - end;
  // "One. |Two. |Three." and "One. T|wo. T|hree." are the same change. The one that ends between words is where someone stopped.
  for (let back = 0; back <= start; back++) { if (back === start || /\s/.test(after[stop - back - 1] ?? " ")) return back === start && start ? stop : stop - back; if (after[start - back - 1] !== after[stop - back - 1]) return stop; }
  return stop;
}

const ROOM = 360, NEXT = 120;
/** The last lines up to that place, and the first words after it. Starts at a sentence where it can. */
export function lastLines(text: string, at: number | null): { before: string; after: string; at: number } {
  // Empty lines at the end aren't where anyone stopped.
  let stop = Math.min(at ?? text.length, text.length); while (stop > 0 && /\s/.test(text[stop - 1])) stop--;
  let from = Math.max(0, stop - ROOM);
  if (from > 0) { const part = text.slice(from, stop), sentence = part.search(/(?<=[.!?…]["”’)]*\s+|\n)\S/), word = part.search(/(?<=\s)\S/); from += sentence >= 0 && sentence < part.length - 80 ? sentence : Math.max(0, word); }
  const line = text.slice(stop).split("\n")[0], after = line.length > NEXT ? line.slice(0, line.lastIndexOf(" ", NEXT) > 0 ? line.lastIndexOf(" ", NEXT) : NEXT) : line;
  return { before: text.slice(from, stop).replace(/\n{2,}/g, "\n"), after, at: stop };
}
