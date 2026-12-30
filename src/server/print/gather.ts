import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { lookFacts } from "@/lib/brief";
import { assetsIn, docOf, type Doc } from "@/lib/doc";
import type { Look } from "@/lib/prompt";
import { sectionsOf, type Material } from "@/lib/material";
import type { Fact, Section } from "@/lib/papers";
import { formatWhen, isWhen } from "@/lib/release";
import { childrenOf, treeOf, wordsIn } from "@/lib/work-state";
import { modeOf, workspaceOf, workspaces, type Slot } from "@/lib/work";
import { isLinkKind } from "@/lib/world";
import { assets } from "@/server/db/schema";
import { briefs, getEntry, linksOf, withCurrentTitles } from "@/server/world/entries";
import { briefOf } from "@/server/world/insights";
import { getTypes, NotFound, type EntryType, type Tx } from "@/server/world/universe";
import { loadWork, workTexts, type WorkData, type WorkPart } from "@/server/world/work";

/** Facts in words. Secret ones stay behind unless they were asked for. */
function factsOf(type: EntryType | undefined, fields: Record<string, unknown>, linked: (fieldId: string) => string[], secrets: boolean): Fact[] {
  return (type?.fields ?? []).filter((f) => secrets || !f.secret).flatMap((f): Fact[] => {
    if (isLinkKind(f.kind)) { const names = linked(f.id); return names.length ? [{ label: f.label, value: names.join(", ") }] : []; }
    const v = fields[f.id]; if (v === null || v === undefined || v === "" || f.kind === "image") return [];
    return [{ label: f.label, value: f.kind === "boolean" ? (v ? "Yes" : "No") : f.kind === "when" && isWhen(v) ? formatWhen(v) : typeof v === "number" ? v.toLocaleString("en", { useGrouping: false, maximumFractionDigits: 10 }) : String(v) }];
  });
}
async function pageSection(db: Tx, types: EntryType[], id: string, secrets: boolean, note?: string): Promise<Section | null> {
  const e = await getEntry(db, id); if (!e) return null;
  const type = types.find((t) => t.id === e.typeId), out = (await linksOf(db, id)).filter((l) => l.fieldId && l.origin === "field"), ends = out.map((l) => ({ field: l.fieldId!, other: l.sourceId === id ? l.targetId : l.sourceId, mine: type?.fields.some((f) => f.id === l.fieldId) })), names = new Map((await briefs(db, ends.map((x) => x.other))).map((b) => [b.id, b.title]));
  return { title: e.title, summary: e.summary, note, image: e.imageId, body: await withCurrentTitles(db, e.body), facts: factsOf(type, e.fields, (f) => ends.filter((x) => x.mine && x.field === f).flatMap((x) => names.get(x.other) ?? []), secrets) };
}
/** Up to three pictures of how something should look */
const shots = (l: Look | null): Doc | null => (l?.pictures.length ? docOf(...l.pictures.slice(0, 3).map((assetId) => ({ type: "image", attrs: { assetId } }))) : null);
export type Ask = { what: "page" | "work" | "brief"; /** One draft or episode out of the piece */ part: string | null; secrets: boolean };

export async function gather(db: Tx, universeId: string, id: string, ask: Ask): Promise<Material> {
  const types = await getTypes(db, universeId), typeOf = (x: string) => types.find((t) => t.id === x);
  if (ask.what === "brief") {
    const b = await briefOf(db, universeId, id), pages = (heading: string, list: typeof b.cast) => ({ heading, list: list.map((p): Section => ({ title: p.title, summary: p.summary, image: p.imageId, facts: [...p.facts, ...lookFacts(p.look)], body: shots(p.look) })) });
    const about: Fact[] = [["Medium", b.medium], ["Part of", b.series.join(", ")], ["Release", b.release ? formatWhen(b.release) : ""], ["Logline", b.logline], ["Pitch", b.pitch]].flatMap(([label, value]) => (value ? [{ label, value }] : []));
    return { kind: "page", title: `${b.title} brief`, byline: "", section: { title: b.title, summary: b.summary, image: b.imageId, facts: about, sections: b.guide ? [{ title: "How it should look", facts: lookFacts(b.guide), body: shots(b.guide) }] : [], parts: [{ heading: "What’s needed", list: b.asks.map((a) => ({ title: a.ask, summary: a.dueOn ? `By ${formatWhen(a.dueOn)}` : "" })) }, pages("Characters", b.cast), pages("Places", b.settings)] } };
  }
  if (ask.what === "page") { const section = await pageSection(db, types, id, ask.secrets); if (!section) throw new NotFound(); return { kind: "page", title: section.title, byline: "", section }; }

  const data = await loadWork(db, universeId, id), root = data.parts.find((p) => p.id === id)!, texts = await workTexts(db, id), kind = workspaceOf(typeOf(root.typeId), root), mode = modeOf[kind], text = (p: WorkPart): Doc | null => texts[p.id] ?? null;
  const base = { title: root.title || "Untitled", byline: root.work.cover?.byline ?? "" };
  if (kind === "manuscript") {
    const top = childrenOf(data, id, ["chapter", "scene"]), chapters: { title: string | null; scenes: (Doc | null)[] }[] = [];
    if (text(root)?.content?.length) chapters.push({ title: null, scenes: [text(root)] });
    for (const p of top) {
      if (p.key === "chapter") chapters.push({ title: p.title, scenes: [text(p), ...childrenOf(data, p.id, "scene").map(text)] });
      else if (chapters.at(-1)?.title === null) chapters.at(-1)!.scenes.push(text(p)); else chapters.push({ title: null, scenes: [text(p)] });
    }
    return { kind, ...base, words: wordsIn(data, id), chapters };
  }
  if (kind === "show" || (mode && mode !== "prose")) {
    const all = kind === "show" ? treeOf(data, id).filter((p) => p.key === "episode") : childrenOf(data, id, "draft"), one = all.find((p) => p.id === ask.part), season = one && data.parts.find((p) => p.id === ask.part);
    const chosen = one ? [one] : kind === "show" ? all.filter((p) => p.words) : all.slice(-1);
    return { kind: "script", ...base, mode: mode ?? "screenplay", note: kind === "show" ? (season ? season.title : "") : chosen[0]?.title ?? "", scripts: chosen.map((p) => ({ title: p.title || "Untitled", doc: text(p) })) };
  }
  if (kind === "handbook") {
    const picks = data.picks.filter((p) => p.sourceId === id && p.slot === "chapter"), chapters: Section[] = [];
    for (const p of picks) { const s = await pageSection(db, types, p.targetId, ask.secrets, p.note); if (s) chapters.push(s); }
    return { kind, ...base, subtitle: root.work.cover?.subtitle ?? "", image: root.imageId, chapters };
  }
  return { kind: "page", ...base, section: designOf(data, root, typeOf, text, ask.secrets) };
}
/** A game, set or puzzle as one document: its own text, then everything in it by kind. */
function designOf(data: WorkData, root: WorkPart, typeOf: (id: string) => EntryType | undefined, text: (p: WorkPart) => Doc | null, secrets: boolean): Section {
  const names = new Map([...data.pages, ...data.parts].map((p) => [p.id, p.title])), tree = ["section", "web_page"];
  const pictures = (id: string, slots: Slot[]): Section["parts"] => [{ heading: "Pictures", list: data.picks.filter((p) => p.sourceId === id && slots.includes(p.slot) && p.file?.kind === "image").map((p) => ({ title: names.get(p.targetId) ?? "", image: p.file!.id, summary: [p.note, p.spot, p.file!.by ? `By ${p.file!.by}` : ""].filter(Boolean).join("\n") })) }];
  const section = (p: WorkPart): Section => ({ title: p.title, summary: p.summary, image: p.imageId, body: text(p), facts: factsOf(typeOf(p.typeId), p.fields, (f) => (p.links[f] ?? []).flatMap((x) => names.get(x) ?? []), secrets), sections: childrenOf(data, p.id, tree).map(section) });
  const rest = childrenOf(data, root.id).filter((p) => !tree.includes(p.key ?? "")), kinds = [...new Set(rest.map((p) => p.typeId))];
  return { title: root.title, summary: root.summary, image: root.imageId, body: text(root), facts: [{ label: "Medium", value: workspaces[workspaceOf(typeOf(root.typeId), root)] }], sections: childrenOf(data, root.id, tree).map(section), parts: [...kinds.map((k) => ({ heading: typeOf(k)?.plural || typeOf(k)?.name || "Parts", list: rest.filter((p) => p.typeId === k).map(section) })), ...pictures(root.id, ["gallery", "setup", "map"])!] };
}
/** The files behind every picture the material shows */
export async function picturesOf(db: Tx, m: Material) {
  const ids = new Set([...(m.kind === "handbook" && m.image ? [m.image] : []), ...sectionsOf(m).flatMap((s) => [...(s.image ? [s.image] : []), ...assetsIn(s.body)])]);
  return ids.size ? db.select({ id: assets.id, path: assets.path }).from(assets).where(and(inArray(assets.id, [...ids]), eq(assets.kind, "image"), isNull(assets.deletedAt))) : [];
}
