import { formatWhen } from "./release";

export type BriefPage = { id: string; title: string; summary: string; imageId: string | null; facts: { label: string; value: string }[] };
export type PieceBrief = {
  title: string; medium: string; release: string | null; summary: string; logline: string; pitch: string; imageId: string | null; series: string[];
  cast: BriefPage[]; settings: BriefPage[]; asks: { ask: string; dueOn: string | null }[];
};

export function briefMarkdown(b: PieceBrief) {
  const pages = (title: string, list: BriefPage[]) => (list.length ? [`## ${title}`, ...list.flatMap((p) => [`### ${p.title}`, p.summary, p.facts.map((f) => `- **${f.label}:** ${f.value.replace(/\s*\n\s*/g, " ")}`).join("\n")])] : []);
  return [
    `# ${b.title}`, [b.medium, b.series.length ? `part of ${b.series.join(" and ")}` : "", b.release ? `out ${formatWhen(b.release)}` : ""].filter(Boolean).join(", "), b.logline && `> ${b.logline}`, b.summary, b.pitch,
    ...(b.asks.length ? ["## What’s needed", b.asks.map((a) => `- ${a.ask}${a.dueOn ? ` (by ${formatWhen(a.dueOn)})` : ""}`).join("\n")] : []), ...pages("Characters", b.cast), ...pages("Places", b.settings),
  ].filter((x) => x && x.trim()).join("\n\n") + "\n";
}
