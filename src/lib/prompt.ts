/** How something should look: a style guide for the whole world, or a reference sheet for one page of it. */
export type Swatch = { name: string; hex: string };
export type Look = { features: string; mood: string; lighting: string; prompt: string; avoid: string; palette: Swatch[]; /** Files, best first */ pictures: string[] };
export const noLook: Look = { features: "", mood: "", lighting: "", prompt: "", avoid: "", palette: [], pictures: [] };
export type LookData = { /** The page's own sheet, once it has one */ sheet: (Look & { id: string }) | null; guide: (Look & { id: string; title: string }) | null };

const flat = (s: string) => s.replace(/\s*\n\s*/g, ", ").trim(), sentence = (s: string) => { const t = flat(s); return !t || /[.!?]$/.test(t) ? t : `${t}.`; };
const colors = (label: string, list: Swatch[]) => (list.length ? `${label}: ${list.map((c) => [c.name.trim(), c.hex].filter(Boolean).join(" ")).join(", ")}.` : "");

/** One prompt from the page, its reference sheet and the style guide. What the picture shows comes first, since image tools weigh the start most. */
export function buildPrompt({ title, summary, ask, sheet, guide }: { title: string; summary: string; /** What this picture is of, if it's more than a portrait */ ask?: string; sheet: Look | null; guide: Look | null }): string {
  const s = sheet ?? noLook, g = guide ?? noLook, labeled = (label: string, v: string) => (v.trim() ? `${label}: ${sentence(v)}` : ""), avoid = [s.avoid, g.avoid].map((x) => flat(x).replace(/[.\s]+$/, "")).filter(Boolean).join(", ");
  return [
    ask?.trim() ? sentence(ask) : "", title.trim() ? `${title.trim()}${summary.trim() ? `: ${sentence(summary)}` : "."}` : "", labeled("Distinguishing features", s.features), sentence(s.prompt), colors("Colors", s.palette),
    labeled("Mood", g.mood), labeled("Lighting", g.lighting), sentence(g.prompt), colors("Overall palette", g.palette), s.pictures.length ? "Match the attached reference images." : "", avoid ? `Avoid: ${avoid}.` : "",
  ].filter(Boolean).join("\n");
}
