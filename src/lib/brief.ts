import type { Look } from "./prompt";
import { formatWhen } from "./release";

export type BriefPage = { id: string; title: string; summary: string; imageId: string | null; facts: { label: string; value: string }[]; /** From its reference sheet */ look: Look | null };
export type PieceBrief = {
  title: string; medium: string; release: string | null; summary: string; logline: string; pitch: string; imageId: string | null; series: string[];
  cast: BriefPage[]; settings: BriefPage[]; asks: { ask: string; dueOn: string | null }[]; /** The world’s style guide */ guide: Look | null;
};

/** A look in words, for a brief */
export const lookFacts = (l: Look | null) => (l ? [["Mood", l.mood], ["Lighting", l.lighting], ["Look for", l.features], ["Style", l.prompt], ["Avoid", l.avoid], ["Colors", l.palette.map((c) => [c.name.trim(), c.hex].filter(Boolean).join(" ")).join(", ")]].flatMap(([label, value]) => (value.trim() ? [{ label, value }] : [])) : []);
export function briefMarkdown(b: PieceBrief) {
  const pages = (title: string, list: BriefPage[]) => (list.length ? [`## ${title}`, ...list.flatMap((p) => [`### ${p.title}`, p.summary, [...p.facts, ...lookFacts(p.look)].map((f) => `- **${f.label}:** ${f.value.replace(/\s*\n\s*/g, " ")}`).join("\n")])] : []);
  return [
    `# ${b.title}`, [b.medium, b.series.length ? `part of ${b.series.join(" and ")}` : "", b.release ? `out ${formatWhen(b.release)}` : ""].filter(Boolean).join(", "), b.logline && `> ${b.logline}`, b.summary, b.pitch,
    ...(b.asks.length ? ["## What’s needed", b.asks.map((a) => `- ${a.ask}${a.dueOn ? ` (by ${formatWhen(a.dueOn)})` : ""}`).join("\n")] : []), ...(lookFacts(b.guide).length ? ["## How it should look", lookFacts(b.guide).map((f) => `- **${f.label}:** ${f.value.replace(/\s*\n\s*/g, " ")}`).join("\n")] : []), ...pages("Characters", b.cast), ...pages("Places", b.settings),
  ].filter((x) => x && x.trim()).join("\n\n") + "\n";
}
