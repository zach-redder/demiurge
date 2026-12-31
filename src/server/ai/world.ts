import "server-only";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { refOf } from "@/lib/assistant";
import { formatDate, formatTimes, hasTimes } from "@/lib/calendar";
import { findNames, type Memory, type Named } from "@/lib/editor";
import { formatWhen, isWhen } from "@/lib/release";
import { inReleaseOrder } from "@/lib/slate";
import { beatKinds } from "@/lib/story";
import { agesIn } from "@/lib/threads";
import { isLinkKind } from "@/lib/world";
import { entries, entryReads, entryTypes, links } from "@/server/db/schema";
import { briefs, getEntry, linksOf } from "@/server/world/entries";
import { around, within } from "@/server/world/parts";
import { storyData, type StoryData } from "@/server/world/stories";
import { getCalendar, getTypes, type EntryType, type Tx } from "@/server/world/universe";

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max).replace(/\s+\S*$/, "")} […]` : s);
/** Text of the owner's inside a tag of ours can't close it. */
export const inside = (s: string) => s.replace(/<(?=\/?(?:page|text|scene|piece|world|earlier|author_only)\b)/gi, "‹");
const cite = (e: { id: string; title: string }) => `${e.title} [[${refOf(e.id)}]]`;
export type World = { db: Tx; universeId: string };

/** Every page a text could name, with its other names. Files, notes and parts of pieces aren't names readers meet. */
export async function namedPages({ db, universeId }: World): Promise<Named[]> {
  const rows = await db.select({ id: entries.id, title: entries.title, aliases: entries.aliases }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entryTypes.layout} not in ('part', 'asset', 'style', 'chart', 'board')`, sql`${entryTypes.key} not in ('inbox', 'brainstorm', 'research', 'creator', 'scene_idea')`));
  return rows.map((r) => ({ id: r.id, names: [r.title, ...r.aliases] }));
}

/** One page as Claude reads it: facts, dates, connections, and as much of its text as asked for. */
export async function pageText({ db, universeId }: World, id: string, room = 1500, /** Leaves out what only the author knows */ open = false): Promise<string | null> {
  const entry = await getEntry(db, id); if (!entry || entry.universeId !== universeId) return null;
  const [types, all, calendar] = await Promise.all([getTypes(db, universeId), linksOf(db, id), getCalendar(db, universeId)]), type = types.find((t) => t.id === entry.typeId), out: string[] = [], hidden: string[] = [];
  if (entry.summary) out.push(entry.summary);
  for (const f of type?.fields ?? []) {
    const v = isLinkKind(f.kind) ? all.filter((l) => l.outgoing && l.fieldId === f.id).map((l) => cite(l.entry)).join(", ") : f.kind === "image" || f.kind === "color" ? "" : f.kind === "when" && isWhen(entry.fields[f.id]) ? formatWhen(entry.fields[f.id] as string) : String(entry.fields[f.id] ?? "");
    if (v) (f.secret ? hidden : out).push(`${f.label}: ${clip(v, 1200)}`);
  }
  if (hasTimes(entry.times)) { const span = formatTimes(calendar, entry.times); if (span) out.push(`When: ${span}`); for (const s of entry.times.states ?? []) out.push(`Changes in ${formatDate(calendar, s.at)}: ${s.label}${s.note ? ` (${s.note})` : ""}`); }
  const seen = new Set<string>();
  for (const l of all) {
    if ((l.outgoing && l.fieldId) || l.origin === "part" || l.origin === "pick" || l.origin === "pin") continue;
    if (l.origin === "mention" && seen.size > 24) continue;
    const line = l.origin === "beat" && l.kind ? `${beatKinds[l.kind]}${l.outgoing ? " in" : " of"} ${cite(l.entry)}${l.note ? `: ${clip(l.note, 300)}` : ""}` : `${l.relation} ${cite(l.entry)}${l.note ? ` (${clip(l.note, 300)})` : ""}${l.starts || l.ends ? ` [${formatTimes(calendar, { from: l.starts ?? undefined, to: l.ends ?? undefined })}]` : ""}`;
    if (seen.size < 60 && !seen.has(line)) { seen.add(line); (l.secret ? hidden : out).push(line); }
  }
  if (entry.authorNotes) hidden.push(clip(entry.authorNotes, 1500));
  if (room && entry.bodyText.trim()) out.push(`Text:\n${clip(entry.bodyText, room)}`);
  const attrs = [`id="${refOf(id)}"`, `type="${type?.name ?? "Page"}"`, `status="${entry.canon}"`, ...(entry.aliases.length ? [`also="${entry.aliases.join("; ").replaceAll('"', "'")}"`] : [])].join(" ");
  return `<page ${attrs}>\n${inside([entry.title, ...out].join("\n"))}${hidden.length && !open ? `\n<author_only>${inside(hidden.join("\n"))}</author_only>` : ""}\n</page>`;
}
/** The pages a text rests on, the most used first, within a budget of letters. */
export async function pagesFor(w: World, text: string, alsoIds: string[], self: string[], budget = 40_000) {
  const found = findNames(text, await namedPages(w)), count = new Map<string, number>(); for (const id of alsoIds) count.set(id, 1000); for (const f of found) count.set(f.id, (count.get(f.id) ?? 0) + 1);
  const out: string[] = [], ids: string[] = []; let left = budget;
  for (const id of [...count.entries()].filter(([id]) => !self.includes(id)).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([id]) => id)) { const t = await pageText(w, id, left > budget / 2 ? 1500 : 500); if (!t) continue; if (t.length > left) break; left -= t.length; out.push(t); ids.push(id); }
  return { text: out.join("\n"), ids };
}
/** How this world works: its rules, laws and systems, briefly. */
export async function rulesOf({ db, universeId }: World, budget = 16_000) {
  const rows = await db.select({ id: entries.id, title: entries.title, summary: entries.summary, bodyText: entries.bodyText, type: entryTypes.name }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), inArray(entryTypes.key, ["universe", "rule", "mechanism", "law"]), sql`${entries.canon} <> 'Retired'`)).orderBy(sql`${entryTypes.key} <> 'universe'`, entries.createdAt);
  let left = budget; const out: string[] = [];
  for (const r of rows) { const line = `${r.type}: ${cite(r)}. ${r.summary || clip(r.bodyText, 400)}`; if (line.length > left) break; left -= line.length; out.push(line); }
  return inside(out.join("\n"));
}

export type TextPart = { id: string; title: string; type: string; words: number; text: string; fields: Record<string, unknown>; memory: Memory | null; memoryOf: string };
/** The parts of a piece that hold text, in reading order. Of several drafts, only the last. */
export async function textParts({ db }: World, rootId: string): Promise<TextPart[]> {
  const ids = await within(db, [rootId]); if (!ids.length) return [];
  const [rows, edges] = await Promise.all([
    db.select({ id: entries.id, title: entries.title, key: entryTypes.key, type: entryTypes.name, words: entries.words, text: entries.bodyText, fields: entries.fields, memory: entryReads.memory, memoryOf: entryReads.memoryOf }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).leftJoin(entryReads, eq(entryReads.entryId, entries.id)).where(and(inArray(entries.id, ids), isNull(entries.deletedAt))),
    db.select({ from: links.sourceId, to: links.targetId, position: links.position }).from(links).where(and(eq(links.origin, "part"), isNull(links.deletedAt), inArray(links.sourceId, ids))).orderBy(links.position, links.createdAt),
  ]), by = new Map(rows.map((r) => [r.id, r])), kids = Map.groupBy(edges, (e) => e.to), out: TextPart[] = [], seen = new Set<string>();
  const visit = (id: string) => {
    const r = by.get(id); if (!r || seen.has(id)) return; seen.add(id);
    if (r.text.trim()) out.push({ id, title: r.title, type: r.type, words: r.words, text: r.text, fields: r.fields, memory: r.memory, memoryOf: r.memoryOf ?? "" });
    const below = (kids.get(id) ?? []).flatMap((k) => by.get(k.from) ?? []), last = below.findLast((b) => b.key === "draft");
    for (const b of below) if (b.key !== "draft" || b === last) visit(b.id);
  };
  visit(rootId); return out;
}
export const memoryText = (m: Memory) => [m.summary, ...m.facts.map((f) => `Fact: ${f}`), ...m.learns.map((l) => `${l.who} learns: ${l.what}`), ...m.introduces.map((i) => `${i.explained ? "Explains" : "First names, without explaining"}: ${i.name}`), ...m.changes.map((c) => `${c.who} changes: ${c.how}`)].join("\n");

/** Works a reader will have met before this one: out earlier, or what this is a sequel to. Series mates and shared casts first. */
export function earlierWorks(story: StoryData, pieceId: string) {
  const me = story.pieces.find((p) => p.id === pieceId); if (!me) return [];
  const order = inReleaseOrder(story.pieces.filter((p) => p.canon !== "Retired" || p.id === pieceId)).map((p) => p.id), at = order.indexOf(pieceId), before = new Set(at >= 0 ? order.slice(0, at) : []);
  for (let edge = [...me.sequelTo], n = 0; edge.length && n < 50; n++) { const next: string[] = []; for (const id of edge) if (id !== pieceId && !before.has(id)) { before.add(id); next.push(...(story.pieces.find((p) => p.id === id)?.sequelTo ?? [])); } edge = next; }
  const near = (p: (typeof story.pieces)[number]) => Number(me.sequelTo.includes(p.id)) * 4 + p.seriesIds.filter((s) => me.seriesIds.includes(s)).length * 3 + p.cast.filter((c) => me.cast.includes(c)).length;
  return story.pieces.filter((p) => before.has(p.id)).sort((a, b) => near(b) - near(a) || order.indexOf(b.id) - order.indexOf(a.id));
}
/** What this piece does with threads and secrets, and what readers were already told. */
export function threadsText(story: StoryData, pieceId: string, beforeIds: string[]) {
  const seen = new Set(beforeIds), out: string[] = [];
  for (const t of [...story.threads, ...story.reveals]) {
    const secret = story.reveals.some((r) => r.id === t.id), here = t.beats.filter((b) => b.pieceId === pieceId), earlier = t.beats.filter((b) => seen.has(b.pieceId)); if (!here.length && !earlier.length) continue;
    const told = secret ? (earlier.some((b) => b.kind === "reveal") ? "Readers already know this." : `Readers do not know this yet${earlier.length ? `, but had ${earlier.length} ${earlier.length === 1 ? "hint" : "hints"}` : ""}.`) : "";
    out.push(`${secret ? "Secret" : "Thread"}: ${cite(t)}. ${t.summary} ${told}${here.map((b) => ` Here: ${beatKinds[b.kind]}${b.partTitle ? ` in “${b.partTitle}”` : ""}${b.note ? ` (${b.note})` : ""}.`).join("")}`);
  }
  return inside(out.join("\n"));
}
/** The piece a page belongs to, if it is one or sits in one. */
export async function pieceOf({ db }: World, id: string, types: EntryType[]) {
  const up = await around(db, id), rootId = up.at(-1) ?? id, [root] = await briefs(db, [rootId]);
  return root && types.find((t) => t.id === root.typeId)?.key === "piece" ? root : null;
}
export async function agesText({ db, universeId }: World, pieceId: string, story: StoryData) {
  const piece = story.pieces.find((p) => p.id === pieceId); if (!piece?.cast.length) return "";
  const people = await db.select({ id: entries.id, title: entries.title, times: entries.times }).from(entries).where(and(eq(entries.universeId, universeId), inArray(entries.id, piece.cast)));
  return people.flatMap((p) => { const a = agesIn(story.calendar, p.times, piece.times); return a ? [`${cite(p)} is ${a} in this piece.`] : []; }).join("\n");
}
/** Full pages behind the short references in an answer. Only pages of this world, and only ones that can be seen. */
export async function resolveRefs({ db, universeId }: World, refs: Iterable<string>) {
  const list = [...new Set(refs)].filter((r) => /^[0-9a-f]{8}$/.test(r)).slice(0, 200); if (!list.length) return new Map<string, { id: string; title: string }>();
  const rows = await db.select({ id: entries.id, title: entries.title }).from(entries).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), or(...list.map((r) => sql`${entries.id} between ${`${r}-0000-0000-0000-000000000000`}::uuid and ${`${r}-ffff-ffff-ffff-ffffffffffff`}::uuid`))));
  return new Map(rows.map((r) => [refOf(r.id), r]));
}
/** Pages about any of these words, the closest first. */
export async function lookUp({ db, universeId }: World, words: string, limit = 12) {
  const list = [...new Set(words.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].slice(0, 20); if (!list.length) return [];
  const q = sql`to_tsquery('english', ${list.join(" | ")})`, name = sql`lower(${entries.title} || ' ' || join_text(${entries.aliases}))`, named = sql.join(list.map((w) => sql`(case when ${name} ~ ${`\\m${w}\\M`} then 1 else 0 end)`), sql` + `);
  return db.select({ id: entries.id, title: entries.title, type: entryTypes.name, summary: entries.summary, excerpt: sql<string>`ts_headline('english', ${entries.bodyText}, ${q}, 'StartSel=, StopSel=, MaxWords=40, MinWords=15, MaxFragments=2')` }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId))
    .where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entryTypes.key} <> 'asset'`, sql`(${entries.search} @@ ${q} or ${named} > 0)`)).orderBy(sql`(${named}) desc`, sql`ts_rank(${entries.search}, ${q}) desc`, entries.id).limit(limit);
}
/** Every page by name, so Claude knows what there is to open. */
export async function indexText({ db, universeId }: World, budget = 30_000) {
  const rows = await db.select({ id: entries.id, title: entries.title, type: entryTypes.name }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${entryTypes.layout} not in ('part', 'asset')`, sql`${entryTypes.key} <> 'inbox'`)).orderBy(entryTypes.name, entries.title, entries.id);
  const out: string[] = []; let left = budget, type = "";
  for (const r of rows) { const line = `${r.type === type ? "" : `${r.type}:\n`}${cite(r)}`; if ((left -= line.length) < 0) { out.push(`There are ${rows.length - out.length} more pages. Search to find them.`); break; } type = r.type; out.push(line); }
  return inside(out.join("\n"));
}
/** Every scene a person, place or thread is in, in release order, as remembered or as written. */
export async function appearances(w: World, id: string, budget = 120_000) {
  const { db } = w, rows = await db.select({ from: links.sourceId, to: links.targetId }).from(links).where(and(isNull(links.deletedAt), or(eq(links.sourceId, id), eq(links.targetId, id)))), near = new Set(rows.flatMap((r) => [r.from, r.to]));
  const story = await storyData(db, w.universeId), order = [...inReleaseOrder(story.pieces), ...story.pieces.filter((p) => !p.release)], self = (await namedPages(w)).filter((n) => n.id === id), out: string[] = []; let left = budget; near.delete(id);
  for (const p of order) {
    const whole = p.id === id, parts = (await textParts(w, p.id)).filter((x) => whole || near.has(x.id) || findNames(x.text, self).length > 0); if (!parts.length) continue;
    const body = inside(parts.map((x) => `“${x.title}” [[${refOf(x.id)}]]: ${x.memory ? memoryText(x.memory) : clip(x.text, 1500)}`).join("\n")); if ((left -= body.length) < 0) break;
    out.push(`<earlier work="${p.title.replaceAll('"', "'")}">\n${body}\n</earlier>`);
  }
  return out.join("\n");
}
export { storyData };
