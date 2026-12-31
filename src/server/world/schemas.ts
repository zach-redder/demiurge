import { z } from "zod";
import { chartFonts, chartKinds, inks, lineStyles, textures, type ChartFont, type ChartKind, type Drawing, type LineStyle, type Texture } from "@/lib/chart";
import type { Board } from "@/lib/board";
import type { Doc } from "@/lib/doc";
import type { Cover } from "@/lib/tint";
import { cardFrames, workspaces, type CardFrame, type Workspace } from "@/lib/work";
import { canons, credits, fieldKinds, flagKinds, flagPlaces, type FieldKind, type FlagKind, type CreditKind, type ViewFilters } from "@/lib/world";

/** What the browser may send. Everything is checked here before it reaches the database. */
export const id = z.uuid();
export const accent = z.enum(["brass", "teal", "violet", "ember", "pale", "faint"]);
const line = (max: number) => z.string().max(max);
const keysOf = <K extends string>(o: Record<K, unknown>) => z.enum(Object.keys(o) as [K, ...K[]]);

const MAX_DEPTH = 60;
const okDoc = (n: unknown, depth = 0): n is Doc => {
  if (typeof n !== "object" || n === null || depth > MAX_DEPTH) return false;
  const d = n as Doc;
  return typeof d.type === "string" && (d.text === undefined || typeof d.text === "string") && (d.marks === undefined || Array.isArray(d.marks))
    && (d.content === undefined || (Array.isArray(d.content) && d.content.every((c) => okDoc(c, depth + 1))));
};
export const doc = z.custom<Doc>((v) => okDoc(v) && v.type === "doc", "Not a document");

export const worldDate = z.strictObject({ era: id, year: z.number().int().min(-1_000_000).max(1_000_000_000), part: z.number().int().min(0).max(99).optional(), day: z.number().int().min(1).max(100_000).optional() });
export const times = z.strictObject({ from: worldDate, to: worldDate, states: z.array(z.strictObject({ id, at: worldDate, label: line(300), note: line(4000).optional() })).max(200) }).partial();
export const calendar = z.strictObject({
  eras: z.array(z.strictObject({ id, years: z.number().int().min(1).max(1_000_000_000).nullable(), countsDown: z.boolean().optional() })).max(200),
  parts: z.array(z.strictObject({ name: line(60).trim().min(1), days: z.number().int().min(1).max(100_000) })).max(100),
  partName: line(40).trim().min(1), dayName: line(40).trim().min(1), yearName: line(40).trim().min(1),
});
/** A real calendar day, such as 2031-06-14. */
export const day = z.iso.date();

export const work = z.strictObject({
  frame: keysOf<CardFrame>(cardFrames), reading: z.enum(["ltr", "rtl"]), constraint: line(4000), workspace: keysOf<Workspace>(workspaces), mapView: line(80),
  titles: z.array(z.strictObject({ id, text: line(500), chosen: z.boolean() })).max(200), checklist: z.array(z.strictObject({ id, text: line(500), done: z.boolean() })).max(200),
  palette: z.array(z.strictObject({ id, name: line(120), hex: z.string().regex(/^#[0-9a-f]{6}$/i) })).max(60), cover: z.strictObject({ subtitle: line(500), byline: line(500) }),
}).partial();


const spot = z.tuple([z.number().min(-100_000).max(100_000), z.number().min(-100_000).max(100_000)]), size = z.number().min(0).max(20_000), share = z.number().min(0).max(1), turn = z.number().min(-360).max(360), named = z.string().min(1).max(64);
const ink = z.union([keysOf(inks), z.string().regex(/^#[0-9a-f]{6}$/i)]), texture = keysOf<Texture>(textures), run = z.array(spot).min(2).max(5000);
const item = z.discriminatedUnion("t", [
  z.strictObject({ id: named, t: z.literal("area"), points: run, ink, texture, smooth: z.boolean(), rough: share, soft: size, opacity: share, edge: ink.nullable(), width: size, shore: z.boolean() }),
  z.strictObject({ id: named, t: z.literal("line"), points: run, ink, style: keysOf<LineStyle>(lineStyles), smooth: z.boolean(), rough: share, width: size, opacity: share }),
  z.strictObject({ id: named, t: z.literal("symbol"), at: spot, symbol: line(40), file: id.nullable(), size, turn, ink }),
  z.strictObject({ id: named, t: z.literal("label"), at: spot, text: line(500), font: keysOf<ChartFont>(chartFonts), italic: z.boolean(), size, spacing: z.number().min(-100).max(1000), turn, ink, curve: run.nullable() }),
  z.strictObject({ id: named, t: z.literal("pin"), at: spot, entryId: id, named: z.boolean(), size }),
  z.strictObject({ id: named, t: z.literal("picture"), at: spot, w: size, h: size, turn, file: id, opacity: share }),
]);
const side = z.number().min(100).max(20_000);
export const drawing = z.strictObject({
  kind: keysOf<ChartKind>(chartKinds), size: z.tuple([side, side]), ground: z.strictObject({ ink, texture, file: id.nullable() }), grid: z.strictObject({ on: z.boolean(), step: z.number().min(5).max(5000) }),
  scale: z.strictObject({ on: z.boolean(), at: spot, length: size, label: line(120) }), compass: z.strictObject({ on: z.boolean(), at: spot, size, turn, label: line(40) }),
  layers: z.array(z.strictObject({ id: named, name: line(120), hidden: z.boolean(), locked: z.boolean(), opacity: share, items: z.array(item).max(10_000) })).max(100),
}) satisfies z.ZodType<Drawing>;

const place = { id: named, at: spot, w: z.number().min(20).max(4000) };
export const board = z.strictObject({
  cards: z.array(z.discriminatedUnion("t", [
    z.strictObject({ ...place, t: z.literal("page"), entryId: id }), z.strictObject({ ...place, t: z.literal("picture"), file: id, h: z.number().min(10).max(20_000) }), z.strictObject({ ...place, t: z.literal("note"), text: line(10_000), accent: accent.nullable() }),
  ])).max(2000),
  lines: z.array(z.strictObject({ id: named, from: named, to: named, label: line(500) })).max(5000),
}) satisfies z.ZodType<Board>;
export const cover = z.strictObject({ id, y: z.number().min(0).max(100), tint: z.string().regex(/^#[0-9a-f]{6}$/) }) satisfies z.ZodType<Cover>;

export const patch = z.strictObject({
  title: line(500), aliases: z.array(line(300)).max(100), summary: line(4000), body: doc.nullable(), fields: z.record(id, z.union([line(50_000), z.number(), z.boolean(), z.null()])),
  authorNotes: line(200_000), times, work, drawing, board, canon: z.enum(canons), typeId: id, accent: accent.nullable(), icon: line(40).nullable(), imageId: id.nullable(), cover: cover.nullable(),
}).partial();
export const save = z.strictObject({ version: z.number().int().positive(), patch: patch.optional(), links: z.record(id, z.array(id).max(500)).optional(), day: day.optional() });

export const filters = z.object({
  q: line(300), type: z.array(id), tag: z.array(line(100)), canon: z.array(z.enum(canons)), linksTo: id, section: line(40), sort: z.enum(["recent", "title"]),
}).partial() satisfies z.ZodType<ViewFilters>;

export const flagKind = keysOf<FlagKind>(flagKinds);
export const flag = z.strictObject({ id: id.optional(), entryId: id, kind: flagKind, note: line(2000), place: z.enum(flagPlaces), fieldId: id.optional(), quote: line(2000).optional() });
export const creditPatch = z.strictObject({ credit: keysOf<CreditKind>(credits), creatorId: id.nullable(), tool: line(200), prompt: line(20_000), license: line(2000), madeOn: line(40) }).partial();
export const type = z.strictObject({ name: line(80).trim().min(1), plural: line(80).trim().min(1), section: line(40), group: line(40), icon: line(40), accent, face: z.enum(["display", "reading"]) });
export const field = z.strictObject({
  label: line(80).trim().min(1), kind: keysOf<FieldKind>(fieldKinds), secret: z.boolean(),
  options: z.strictObject({ choices: z.array(line(120)).max(100), typeIds: z.array(id), relationTypeId: id, inverse: z.boolean(), workspaces: z.record(line(120), keysOf<Workspace>(workspaces)) }).partial(),
});
export const relation = z.strictObject({ name: line(80).trim().min(1), inverse: line(80).trim().min(1) });

/** Filters as they appear in a page address: `?q=lamp&type=…&type=…` */
export function filtersFrom(params: Record<string, string | string[] | undefined>): ViewFilters {
  const list = (k: string) => { const v = params[k]; return v === undefined ? undefined : Array.isArray(v) ? v : [v]; }, first = (k: string) => list(k)?.[0] || undefined;
  const raw = { q: first("q"), type: list("type"), tag: list("tag"), canon: list("canon"), linksTo: first("linksTo"), section: first("section"), sort: first("sort") };
  const out: Record<string, unknown> = {};
  // One bad value in an address shouldn't break the page, so it's just ignored.
  for (const [k, v] of Object.entries(raw)) if (v !== undefined && filters.shape[k as keyof typeof raw].safeParse(v).success) out[k] = v;
  return out as ViewFilters;
}
