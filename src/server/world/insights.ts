import { guideOf, sheetsOf } from "./look";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { eraStart, rangeOf } from "@/lib/calendar";
import type { BriefPage, PieceBrief } from "@/lib/brief";
import { isOut } from "@/lib/release";
import { inReleaseOrder } from "@/lib/slate";
import { QUIET_AFTER, warningsFor } from "@/lib/threads";
import { entries, entryTypes, links, relationTypes, typeFields } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import { productionOf } from "./production";
import { storyData } from "./stories";
import { getTypes, NotFound, type Tx } from "./universe";

/** What Home says about the stories: what's being made, what's next, and which threads were forgotten. */
export async function storyNews(db: Tx, universeId: string, now = Date.now()) {
  const s = await storyData(db, universeId), pieces = s.pieces.filter((p) => p.canon !== "Retired"), line = (p: (typeof pieces)[number]) => ({ id: p.id, title: p.title, medium: p.medium, stage: p.stage, release: p.release, imageId: p.imageId });
  const past = s.stages.at(-1), idea = s.stages[0];
  return {
    making: pieces.filter((p) => p.stage && p.stage !== past && p.stage !== idea && !isOut(p.release, now)).sort((a, b) => s.stages.indexOf(b.stage) - s.stages.indexOf(a.stage)).slice(0, 6).map(line),
    stages: s.stages,
    next: inReleaseOrder(pieces).filter((p) => !isOut(p.release, now)).slice(0, 5).map(line),
    threads: s.threads.filter((t) => t.canon !== "Retired").flatMap((t) => { const w = warningsFor(t.beats, pieces); return w.length ? [{ id: t.id, title: t.title, warnings: w.map((x) => x.text) }] : []; }).slice(0, 6),
  };
}
export type StoryNews = Awaited<ReturnType<typeof storyNews>>;

const PLACES = ["region", "system", "world", "moon", "station"];
export type CoverageRow = Brief & { counts: number[]; total: number; /** Releases since the last appearance, or null if there was none */ since: number | null };

/** Where the stories go, and where they don't. A story set on a moon also covers the world, system and region around it. */
export async function coverage(db: Tx, universeId: string) {
  const s = await storyData(db, universeId), pieces = s.pieces.filter((p) => p.canon !== "Retired"), order = inReleaseOrder(pieces).map((p) => p.id);
  const [rows, edges] = await Promise.all([
    db.select({ id: entries.id, key: entryTypes.key, canon: entries.canon }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), inArray(entryTypes.key, ["character", ...PLACES]))),
    db.select({ from: links.sourceId, to: links.targetId }).from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).where(and(eq(links.universeId, universeId), isNull(links.deletedAt), inArray(relationTypes.key, ["located_in", "orbits"]))),
  ]);
  const up = Map.groupBy(edges, (e) => e.from), around = (ids: string[]) => { const seen = new Set(ids); for (const id of seen) for (const e of up.get(id) ?? []) seen.add(e.to); return seen; };
  const phases = s.phases.filter((p) => p.canon !== "Retired"), columns = [...phases.map((p) => ({ id: p.id as string | null, title: p.title })), { id: null, title: "No phase" }];
  const used = new Map(pieces.map((p) => [p.id, new Set([...p.cast, ...around(p.settings)])])), names = new Map((await briefs(db, rows.map((r) => r.id))).map((b) => [b.id, b]));
  const table = (keys: string[]): CoverageRow[] => rows.filter((r) => keys.includes(r.key ?? "") && r.canon !== "Retired").map((r) => {
    const mine = pieces.filter((p) => used.get(p.id)!.has(r.id)), last = Math.max(-1, ...mine.map((p) => order.indexOf(p.id)));
    return { ...names.get(r.id)!, counts: columns.map((c) => mine.filter((p) => (phases.some((x) => x.id === p.phaseId) ? p.phaseId : null) === c.id).length), total: mine.length, since: last < 0 ? null : order.length - 1 - last };
  }).sort((a, b) => b.total - a.total || a.title.localeCompare(b.title));
  const c = s.calendar, spans = pieces.flatMap((p) => rangeOf(c, p.times, true) ?? []).reduce<[number, number][]>((all, x, i, flat) => (i % 2 ? all : [...all, [x, flat[i + 1]]]), []);
  return {
    columns, characters: table(["character"]), places: table(PLACES), quietAfter: QUIET_AFTER, pieces: pieces.length,
    eras: c.eras.filter((e, i) => { const from = eraStart(c, e.id)!, to = i === c.eras.length - 1 && e.years === null ? Infinity : from + (e.years ?? 100); return !spans.some(([a, b]) => a < to && b > from); }).map((e) => ({ id: e.id, title: e.title })),
  };
}
export type Coverage = Awaited<ReturnType<typeof coverage>>;

/** What a creator needs to know about a piece. Secret facts and author notes never leave this function. */
export async function briefOf(db: Tx, universeId: string, id: string): Promise<PieceBrief> {
  const s = await storyData(db, universeId), p = s.pieces.find((x) => x.id === id);
  if (!p) throw new NotFound();
  const ids = [p.id, ...p.cast, ...p.settings], [rows, types, production, guide, sheets] = await Promise.all([
    db.select({ id: entries.id, title: entries.title, summary: entries.summary, typeId: entries.typeId, fields: entries.fields, imageId: entries.imageId }).from(entries).where(and(inArray(entries.id, ids), isNull(entries.deletedAt))), getTypes(db, universeId), productionOf(db, universeId, id), guideOf(db, universeId), sheetsOf(db, universeId, [...p.cast, ...p.settings]),
  ]);
  const page = (x: string): BriefPage[] => rows.filter((r) => r.id === x).map((r) => ({
    id: r.id, title: r.title, summary: r.summary, imageId: r.imageId, look: sheets.get(r.id) ?? null,
    facts: (types.find((t) => t.id === r.typeId)?.fields ?? []).filter((f) => !f.secret).flatMap((f) => { const v = r.fields[f.id]; return (typeof v === "string" && v.trim()) || typeof v === "number" ? [{ label: f.label, value: String(v) }] : []; }),
  }));
  const own = rows.find((r) => r.id === id)!, field = (key: string) => types.find((t) => t.id === own.typeId)?.fields.find((x) => x.key === key), open = (key: string) => Boolean(field(key) && !field(key)!.secret);
  const fact = (key: string) => { const v = open(key) ? own.fields[field(key)!.id] : ""; return typeof v === "string" ? v : ""; };
  // A secret fact may be the piece's own, or sit on the page at the other end. Either way that connection stays out.
  const hidden = await db.select({ source: links.sourceId, target: links.targetId, relation: relationTypes.key }).from(links).innerJoin(typeFields, eq(typeFields.id, links.fieldId)).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId))
    .where(and(isNull(links.deletedAt), eq(typeFields.secret, true), or(eq(links.sourceId, id), eq(links.targetId, id))));
  const shown = (key: string, relation: string, list: string[]) => (open(key) ? list.filter((x) => !hidden.some((h) => h.relation === relation && (h.source === x || h.target === x))) : []);
  const series = shown("series", "part_of", p.seriesIds);
  return {
    title: p.title, medium: fact("medium"), release: open("release") ? p.release : null, summary: p.summary, logline: fact("logline"), pitch: fact("pitch"), imageId: p.imageId, series: s.series.filter((x) => series.includes(x.id)).map((x) => x.title),
    cast: shown("cast", "appears_in", p.cast).flatMap(page), settings: shown("settings", "set_in", p.settings).flatMap(page), asks: production.commissions.filter((c) => c.status !== "Paid").map((c) => ({ ask: c.ask, dueOn: c.dueOn })), guide,
  };
}
