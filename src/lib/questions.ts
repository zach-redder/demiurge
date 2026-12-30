import { random } from "./names";

export type Asked = { title: string; /** Facts the page has room for but doesn't say */ empty: string[]; /** Pages it links to */ linked: string[] };
/** Questions an author can answer about anything. They come from the shape of a page, never from what it's about. */
const always = [
  (t: string) => `What do most people get wrong about ${t}?`, (t: string) => `What would be lost if ${t} had never existed?`, (t: string) => `What does ${t} smell, sound or feel like up close?`, (t: string) => `Who would lie about ${t}, and why?`,
  (t: string) => `What was ${t} like a generation earlier?`, (t: string) => `What small detail about ${t} would only someone who was there know?`, (t: string) => `What rule does ${t} break without anyone saying so?`, (t: string) => `What is the oldest story told about ${t}, and is it true?`,
  (t: string) => `What does ${t} cost, and who pays?`, (t: string) => `If ${t} changed tomorrow, who would notice first?`,
];
const between = [
  (t: string, l: string) => `What do ${t} and ${l} disagree about?`, (t: string, l: string) => `When did ${t} last matter to ${l}?`, (t: string, l: string) => `What would ${l} never say about ${t}?`, (t: string, l: string) => `What would have to happen for ${t} and ${l} to part ways?`,
];
/** One question about a page. Another number gives another question. */
export function questionFor({ title, empty, linked }: Asked, seed: number): string {
  const r = random(seed), pick = <T,>(l: T[]) => l[Math.floor(r() * l.length)], t = title.trim() || "this", roll = r();
  if (empty.length && roll < 0.4) return `${pick(empty)}: the page for ${t} doesn’t say. What comes to mind first?`;
  if (linked.length && roll < 0.75) return pick(between)(t, pick(linked));
  return pick(always)(t);
}
