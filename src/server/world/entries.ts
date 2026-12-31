import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import type { Database } from "@/server/db";
import { assets, assetUses, commissions, editorNotes, entries, entryReads, entryTags, entryTypes, flags, links, relationTypes, revisions, tags, tasks, typeFields, writingDays } from "@/server/db/schema";
import type { Times, WorldDate } from "@/lib/calendar";
import { addCards, filesOn, pagesOn, wordsOnBoard, type Board } from "@/lib/board";
import { filesIn, pinsIn, type Drawing } from "@/lib/chart";
import { assetsIn, countWords, docOf, flagsIn, mentionsIn, plainText, type Doc } from "@/lib/doc";
import { stoppedAt } from "@/lib/stopped";
import type { Cover } from "@/lib/tint";
import { isLinkKind, type Canon, type Snapshot } from "@/lib/world";
import type { Work } from "@/lib/work";
import type { Accent } from "@/components/ui/cx";
import { changeMap, placesOf, purgeFromMap } from "./map";
import { restoreFromTrash, trashEntries, within } from "./parts";
import { NotFound, relationByKey, type Tx } from "./universe";

export { restoreFromTrash, trashEntries };

export const TRASH_DAYS = 30;
const live = isNull(entries.deletedAt);

export type EntryPatch = Partial<{
  title: string; aliases: string[]; summary: string; body: Doc | null; fields: Record<string, unknown>; authorNotes: string; times: Times; work: Work; drawing: Drawing; board: Board;
  canon: Canon; typeId: string; accent: Accent | null; icon: string | null; imageId: string | null; cover: Cover | null;
}>;
type Reason = typeof revisions.$inferSelect["reason"];

const briefColumns = {
  id: entries.id, title: entries.title, summary: entries.summary, canon: entries.canon, accent: entries.accent, icon: entries.icon, imageId: entries.imageId, cover: entries.cover,
  typeId: entries.typeId, updatedAt: entries.updatedAt, pinnedAt: entries.pinnedAt,
};
/** Just enough of an entry to draw a card or a link. */
export async function briefs(db: Tx, ids: Iterable<string>) {
  const list = [...new Set(ids)];
  return list.length ? db.select(briefColumns).from(entries).where(and(inArray(entries.id, list), live)) : [];
}
export type Brief = Omit<Awaited<ReturnType<typeof briefs>>[number], "cover"> & { cover?: Cover | null };

/** What a page says, for search and for counting. A board's notes can be searched too, but only its text counts as written words. */
async function textOf(tx: Tx, { body, board }: { body: Doc | null; board?: Board | null }) { const text = plainText(body, await titlesFor(tx, body)), notes = wordsOnBoard(board); return { bodyText: [text, notes].filter(Boolean).join("\n"), words: countWords(text) }; }

const titlesFor = async (db: Tx, doc: Doc | null | undefined) => {
  const names = new Map((await briefs(db, mentionsIn(doc).keys())).map((e) => [e.id, e.title]));
  return (id: string) => names.get(id);
};

async function snapshotOf(tx: Tx, entry: typeof entries.$inferSelect): Promise<Snapshot> {
  const rows = await tx.select({ fieldId: links.fieldId, targetId: links.targetId }).from(links)
    .where(and(eq(links.sourceId, entry.id), eq(links.origin, "field"), isNull(links.deletedAt))).orderBy(asc(links.position));
  const byField: Record<string, string[]> = {};
  for (const r of rows) if (r.fieldId) (byField[r.fieldId] ??= []).push(r.targetId);
  const { title, aliases, summary, body, fields, authorNotes, canon, typeId, times, work, drawing, board } = entry;
  return { title, aliases, summary, body, fields, authorNotes, canon, typeId, times, work, ...(drawing ? { drawing } : {}), ...(board ? { board } : {}), links: byField };
}
const writeRevision = async (tx: Tx, entry: typeof entries.$inferSelect, reason: Reason) => {
  await tx.insert(revisions).values({ entryId: entry.id, version: entry.version, snapshot: await snapshotOf(tx, entry), reason });
};

/** Makes the link and file-use rows match what the text says now. */
async function syncBody(tx: Tx, entry: typeof entries.$inferSelect) {
  const wanted = mentionsIn(entry.body, await titlesFor(tx, entry.body));
  wanted.delete(entry.id);
  const real = new Set((wanted.size ? await tx.select({ id: entries.id }).from(entries).where(inArray(entries.id, [...wanted.keys()])) : []).map((e) => e.id));
  const mine = and(eq(links.sourceId, entry.id), eq(links.origin, "mention"));
  const keep = [...wanted.keys()].filter((id) => real.has(id));
  // Mention rows are an index of the text, rebuilt from it, so stale ones are removed outright.
  await tx.delete(links).where(keep.length ? and(mine, sql`${links.targetId} not in ${keep}`) : mine);
  if (keep.length) {
    const relation = await relationByKey(tx, entry.universeId, "mentions");
    await tx.insert(links).values(keep.map((targetId, position) => ({
      universeId: entry.universeId, sourceId: entry.id, targetId, relationTypeId: relation.id, origin: "mention" as const, contexts: wanted.get(targetId)!, position,
    }))).onConflictDoUpdate({
      target: [links.sourceId, links.targetId], targetWhere: sql`origin = 'mention' and deleted_at is null`,
      set: { contexts: sql`excluded.contexts`, position: sql`excluded.position` },
    });
  }
  const used = [...assetsIn(entry.body)];
  await tx.delete(assetUses).where(and(eq(assetUses.entryId, entry.id), eq(assetUses.place, "body")));
  if (used.length) {
    const known = await tx.select({ id: assets.id }).from(assets).where(inArray(assets.id, used));
    if (known.length) await tx.insert(assetUses).values(known.map((a) => ({ assetId: a.id, entryId: entry.id, place: "body" })));
  }
  // A flag whose words were deleted has nothing left to point at.
  const quotes = flagsIn(entry.body);
  const open = await tx.select({ id: flags.id, quote: flags.quote }).from(flags).where(and(eq(flags.entryId, entry.id), eq(flags.place, "text"), isNull(flags.deletedAt)));
  for (const f of open) if (quotes.has(f.id) && quotes.get(f.id) !== f.quote) await tx.update(flags).set({ quote: quotes.get(f.id)! }).where(eq(flags.id, f.id));
}

/** Pages and pictures placed on a map or a board, as rows, rebuilt from it like mentions are from the text. A board's lines are only ideas, so they are not among them. */
async function syncDrawing(tx: Tx, entry: typeof entries.$inferSelect) {
  const pins = pinsIn(entry.drawing).union(pagesOn(entry.board)), files = [...filesIn(entry.drawing).union(filesOn(entry.board))], mine = and(eq(links.sourceId, entry.id), eq(links.origin, "pin")); pins.delete(entry.id);
  const keep = pins.size ? (await tx.select({ id: entries.id }).from(entries).where(and(inArray(entries.id, [...pins]), eq(entries.universeId, entry.universeId)))).map((e) => e.id) : [];
  await tx.delete(links).where(keep.length ? and(mine, sql`${links.targetId} not in ${keep}`) : mine);
  if (keep.length) {
    const relation = await relationByKey(tx, entry.universeId, "shows");
    await tx.insert(links).values(keep.map((targetId, position) => ({ universeId: entry.universeId, sourceId: entry.id, targetId, relationTypeId: relation.id, origin: "pin" as const, position }))).onConflictDoNothing();
  }
  await tx.delete(assetUses).where(and(eq(assetUses.entryId, entry.id), eq(assetUses.place, "drawing")));
  const known = files.length ? await tx.select({ id: assets.id }).from(assets).where(inArray(assets.id, files)) : [];
  if (known.length) await tx.insert(assetUses).values(known.map((a) => ({ assetId: a.id, entryId: entry.id, place: "drawing" })));
}

export async function createEntry(db: Database | Tx, input: {
  id?: string; universeId: string; typeId: string; title: string; importBatchId?: string; reason?: Reason; useTemplate?: boolean;
} & Omit<EntryPatch, "typeId" | "title">) {
  const { universeId, typeId, title, importBatchId, reason = "created", useTemplate = true, ...rest } = input;
  return db.transaction(async (tx) => {
    const [type] = await tx.select().from(entryTypes).where(and(eq(entryTypes.id, typeId), isNull(entryTypes.deletedAt)));
    if (!type) throw new NotFound("That type");
    const body = rest.body ?? (useTemplate ? type.template : null);
    const [entry] = await tx.insert(entries).values({
      ...rest, universeId, typeId, importBatchId, title: title.trim() || "Untitled", body, ...(await textOf(tx, { body, board: rest.board })),
      canon: rest.canon ?? (type.group === "Workshop" ? "Brainstorm" : "Draft"),
    }).returning();
    await syncBody(tx, entry);
    if (entry.drawing || entry.board) await syncDrawing(tx, entry);
    await writeRevision(tx, entry, reason);
    return entry;
  });
}

export type SaveResult = { ok: true; version: number; updatedAt: Date } | { ok: false; conflict: true; version: number };

/** Refuses to save over a newer version, so two open tabs can't erase each other's work. */
export async function saveEntry(db: Database | Tx, id: string, version: number, patch: EntryPatch, reason: Reason = "edit", /** The owner's own date, for the daily word count */ day?: string): Promise<SaveResult> {
  return db.transaction(async (tx) => {
    const [now] = await tx.select().from(entries).where(and(eq(entries.id, id), live)).for("update");
    if (!now) throw new NotFound();
    if (now.version !== version) return { ok: false, conflict: true, version: now.version };
    const set: Partial<typeof entries.$inferInsert> = { ...patch, version: version + 1 };
    if (patch.title !== undefined) set.title = patch.title.trim() || "Untitled";
    if (patch.aliases) set.aliases = [...new Set(patch.aliases.map((a) => a.trim()).filter(Boolean))];
    if (patch.body !== undefined || patch.board) Object.assign(set, await textOf(tx, { body: now.body, board: now.board, ...patch }));
    // Only the owner's own writing moves the place Home goes back to.
    if (patch.body !== undefined && reason === "edit") { const at = stoppedAt(now.bodyText, set.bodyText!); if (at !== null) { set.writtenAt = new Date(); set.stoppedAt = at; } }
    if (patch.work) set.work = { ...now.work, ...patch.work };
    // Field values are merged, so saving one never clears another.
    if (patch.fields) set.fields = Object.fromEntries(Object.entries({ ...now.fields, ...patch.fields }).filter(([, v]) => v !== null && v !== undefined && v !== ""));
    const [entry] = await tx.update(entries).set(set).where(eq(entries.id, id)).returning();
    if (patch.body !== undefined) await syncBody(tx, entry);
    if (patch.drawing !== undefined || patch.board !== undefined) await syncDrawing(tx, entry);
    if (day && entry.words !== now.words) await tx.insert(writingDays).values({ universeId: entry.universeId, entryId: id, day, words: entry.words - now.words }).onConflictDoUpdate({ target: [writingDays.entryId, writingDays.day], set: { words: sql`${writingDays.words} + excluded.words` } });
    for (const [place, file] of [["image", patch.imageId], ["cover", patch.cover === null ? null : patch.cover?.id]] as const) if (file !== undefined) {
      await tx.delete(assetUses).where(and(eq(assetUses.entryId, id), eq(assetUses.place, place)));
      if (file) await tx.insert(assetUses).values({ assetId: file, entryId: id, place });
    }
    await writeRevision(tx, entry, reason);
    return { ok: true, version: entry.version, updatedAt: entry.updatedAt };
  });
}

/** A link field's value is its link rows; this replaces them. */
export async function setLinkField(db: Database | Tx, id: string, version: number, fieldId: string, targetIds: string[]): Promise<SaveResult> {
  return db.transaction(async (tx) => {
    const [entry] = await tx.select().from(entries).where(and(eq(entries.id, id), live)).for("update");
    if (!entry) throw new NotFound();
    if (entry.version !== version) return { ok: false, conflict: true, version: entry.version };
    await writeLinkField(tx, entry, fieldId, targetIds);
    const [saved] = await tx.update(entries).set({ version: version + 1 }).where(eq(entries.id, id)).returning();
    await writeRevision(tx, saved, "edit");
    return { ok: true, version: saved.version, updatedAt: saved.updatedAt };
  });
}

async function writeLinkField(tx: Tx, entry: { id: string; universeId: string; typeId: string }, fieldId: string, targetIds: string[]) {
  const [field] = await tx.select().from(typeFields).where(and(eq(typeFields.id, fieldId), isNull(typeFields.deletedAt)));
  if (!field || !isLinkKind(field.kind)) throw new NotFound("That field");
  const wanted = [...new Set(targetIds)].filter((t) => t !== entry.id).slice(0, field.kind === "link" ? 1 : undefined);
  const found = new Set((wanted.length ? await tx.select({ id: entries.id }).from(entries).where(inArray(entries.id, wanted)) : []).map((e) => e.id));
  const targets = wanted.filter((t) => found.has(t));
  const mine = and(eq(links.sourceId, entry.id), eq(links.fieldId, fieldId), eq(links.origin, "field"), isNull(links.deletedAt));
  await tx.update(links).set({ deletedAt: new Date() }).where(targets.length ? and(mine, sql`${links.targetId} not in ${targets}`) : mine);
  if (!targets.length) return;
  const relationTypeId = field.options.relationTypeId ?? (await relationByKey(tx, entry.universeId, "related")).id;
  await tx.insert(links).values(targets.map((targetId, position) => ({ universeId: entry.universeId, sourceId: entry.id, targetId, relationTypeId, origin: "field" as const, fieldId, position })))
    .onConflictDoUpdate({ target: [links.sourceId, links.fieldId, links.targetId], targetWhere: sql`origin = 'field' and deleted_at is null`, set: { position: sql`excluded.position`, relationTypeId } });
}

/** Connects two pages. When they already are, that connection stays, and keeps its note unless there is a new one. */
export async function addLink(db: Tx, input: { universeId: string; sourceId: string; targetId: string; relationTypeId: string; note?: string }) {
  if (input.sourceId === input.targetId) throw new Error("An entry can't link to itself.");
  if ((await briefs(db, [input.sourceId, input.targetId])).length < 2) throw new NotFound();
  const [link] = await db.insert(links).values({ ...input, origin: "manual" })
    .onConflictDoUpdate({ target: [links.sourceId, links.relationTypeId, links.targetId], targetWhere: sql`origin = 'manual' and deleted_at is null`, set: { note: sql`coalesce(nullif(excluded.note, ''), ${links.note})` } }).returning({ id: links.id, /** False when it was there before */ made: sql<boolean>`xmax = 0` });
  return link;
}
export const removeLink = (db: Tx, id: string) => db.update(links).set({ deletedAt: new Date() }).where(and(eq(links.id, id), eq(links.origin, "manual")));
/** Takes a removal back, with the note and dates it had. If the same connection was made again meanwhile, that one stays. */
export const restoreLink = (db: Tx, id: string) => db.transaction(async (tx) => {
  const [old] = await tx.select().from(links).where(and(eq(links.id, id), eq(links.origin, "manual"))); if (!old) throw new NotFound("That connection");
  const [again] = await tx.select({ id: links.id }).from(links).where(and(eq(links.sourceId, old.sourceId), eq(links.targetId, old.targetId), eq(links.relationTypeId, old.relationTypeId), eq(links.origin, "manual"), isNull(links.deletedAt)));
  if (!again) await tx.update(links).set({ deletedAt: null }).where(eq(links.id, id)); return again?.id ?? id;
});
/** What the owner knows about a connection: a note, and when it held. */
export const describeLink = (db: Tx, id: string, about: { note: string; starts: WorldDate | null; ends: WorldDate | null }) => db.update(links).set(about).where(and(eq(links.id, id), isNull(links.deletedAt)));

/** Every link touching an entry, read from its side: the relation's name when it's the source, the opposite name when it's the target. */
export async function linksOf(db: Tx, id: string) {
  const rows = await db.select({
    id: links.id, sourceId: links.sourceId, targetId: links.targetId, origin: links.origin, fieldId: links.fieldId, contexts: links.contexts, note: links.note, position: links.position, kind: links.kind, spot: links.spot, starts: links.starts, ends: links.ends,
    relationId: relationTypes.id, name: relationTypes.name, inverse: relationTypes.inverse, order: relationTypes.position, fieldInverse: typeFields.options, /** From a fact only the owner should see */ secret: sql<boolean>`coalesce(${typeFields.secret}, false)`,
  }).from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).leftJoin(typeFields, eq(typeFields.id, links.fieldId))
    .where(and(or(eq(links.sourceId, id), eq(links.targetId, id)), isNull(links.deletedAt))).orderBy(asc(relationTypes.position), asc(links.position), asc(links.createdAt));
  const others = new Map((await briefs(db, rows.map((r) => (r.sourceId === id ? r.targetId : r.sourceId)))).map((e) => [e.id, e]));
  return rows.flatMap(({ fieldInverse, name, inverse, ...r }) => {
    const outgoing = r.sourceId === id, entry = others.get(outgoing ? r.targetId : r.sourceId);
    // Some fields read backwards: a faction's "Leaders" field means those people lead it.
    const forward = fieldInverse?.inverse ? !outgoing : outgoing;
    return entry ? [{ ...r, outgoing, relation: forward ? name : inverse, entry }] : [];
  });
}
export type EntryLink = Awaited<ReturnType<typeof linksOf>>[number];

export async function setTags(db: Database | Tx, universeId: string, entryId: string, names: string[]) {
  const clean = [...new Map(names.map((n) => n.trim().replace(/\s+/g, " ")).filter(Boolean).reverse().map((n) => [n.toLowerCase(), n])).values()]; // Reversed, so the first spelling wins
  await db.transaction(async (tx) => {
    if (clean.length) await tx.insert(tags).values(clean.map((name) => ({ universeId, name }))).onConflictDoNothing();
    const rows = clean.length ? await tx.select({ id: tags.id }).from(tags).where(and(eq(tags.universeId, universeId), isNull(tags.deletedAt), inArray(sql`lower(${tags.name})`, clean.map((n) => n.toLowerCase())))) : [];
    await tx.delete(entryTags).where(eq(entryTags.entryId, entryId));
    if (rows.length) await tx.insert(entryTags).values(rows.map((r) => ({ entryId, tagId: r.id })));
  });
}
export const tagsOf = async (db: Tx, ids: string[]) => ids.length
  ? db.select({ entryId: entryTags.entryId, name: tags.name }).from(entryTags).innerJoin(tags, eq(tags.id, entryTags.tagId)).where(and(inArray(entryTags.entryId, ids), isNull(tags.deletedAt))).orderBy(asc(tags.name))
  : [];

export async function getEntry(db: Tx, id: string) {
  const [entry] = await db.select().from(entries).where(and(eq(entries.id, id), live));
  return entry ?? null;
}

/** Names inside the text follow renames: each mention shows its target's title as it is now. */
export async function withCurrentTitles(db: Tx, doc: Doc | null): Promise<Doc | null> {
  if (!doc) return doc;
  const known = new Map((await briefs(db, mentionsIn(doc).keys())).map((e) => [e.id, e.title]));
  const visit = (n: Doc): Doc => ({
    ...n,
    ...(n.type === "mention" ? { attrs: { ...n.attrs, title: known.get(String(n.attrs?.id)) ?? n.attrs?.title, missing: !known.has(String(n.attrs?.id)) } } : {}),
    ...(n.content ? { content: n.content.map(visit) } : {}),
  });
  return visit(doc);
}

/** What went along with something else isn't listed on its own. */
export const listTrash = (db: Tx, universeId: string) =>
  db.select({ ...briefColumns, deletedAt: entries.deletedAt }).from(entries).where(and(eq(entries.universeId, universeId), isNotNull(entries.deletedAt), sql`not exists (select 1 from ${links} l join ${entries} p on p.id = l.target_id where l.source_id = ${entries.id} and l.origin = 'part' and l.deleted_at is null and p.deleted_at = ${entries.deletedAt})`)).orderBy(desc(entries.deletedAt));

/** Really deletes. Only ever touches entries already in the trash. Returns stored files that are no longer needed. */
export async function purge(db: Database | Tx, which: { ids: string[] } | { olderThanDays: number }) {
  return db.transaction(async (tx) => {
    const chosen = "ids" in which ? (which.ids.length ? inArray(entries.id, await within(tx, which.ids)) : sql`false`) : lt(entries.deletedAt, new Date(Date.now() - which.olderThanDays * 86_400_000));
    const ids = (await tx.select({ id: entries.id }).from(entries).where(and(isNotNull(entries.deletedAt), chosen))).map((e) => e.id);
    if (!ids.length) return [];
    await purgeFromMap(tx, ids);
    const files = await tx.delete(assets).where(inArray(assets.entryId, ids)).returning({ id: assets.id, path: assets.path });
    if (files.length) {
      // A page can't go on showing a picture that no longer exists.
      const gone = files.map((f) => f.id); await tx.update(entries).set({ imageId: null }).where(inArray(entries.imageId, gone)); await tx.update(entries).set({ cover: null }).where(inArray(sql`${entries.cover}->>'id'`, gone));
      await tx.delete(assetUses).where(inArray(assetUses.assetId, gone));
    }
    await tx.delete(links).where(or(inArray(links.sourceId, ids), inArray(links.targetId, ids)));
    for (const t of [revisions, entryTags, flags, assetUses, tasks, commissions, writingDays, editorNotes, entryReads]) await tx.delete(t).where(inArray(t.entryId, ids));
    await tx.delete(entries).where(inArray(entries.id, ids));
    return files.flatMap((f) => (f.path ? [f.path] : []));
  });
}

export const listRevisions = (db: Tx, entryId: string) =>
  db.select({ id: revisions.id, version: revisions.version, reason: revisions.reason, createdAt: revisions.createdAt }).from(revisions).where(eq(revisions.entryId, entryId)).orderBy(desc(revisions.version));
export async function getRevision(db: Tx, id: string) {
  const [row] = await db.select().from(revisions).where(eq(revisions.id, id));
  return row ?? null;
}

/** Brings back an old state as a new version, so restoring can itself be undone. */
export async function restoreRevision(db: Database | Tx, revisionId: string) {
  return db.transaction(async (tx) => {
    const revision = await getRevision(tx, revisionId);
    if (!revision) throw new NotFound("That version");
    const [entry] = await tx.select().from(entries).where(and(eq(entries.id, revision.entryId), live)).for("update");
    if (!entry) throw new NotFound();
    const { links: byField, ...content } = revision.snapshot;
    const [saved] = await tx.update(entries).set({ ...content, drawing: content.drawing ?? null, board: content.board ?? null, stoppedAt: null, ...(await textOf(tx, content)), version: entry.version + 1 }).where(eq(entries.id, entry.id)).returning();
    const current = await snapshotOf(tx, saved);
    const known = new Set((await tx.select({ id: typeFields.id }).from(typeFields).where(isNull(typeFields.deletedAt))).map((f) => f.id));
    for (const fieldId of new Set([...Object.keys(current.links), ...Object.keys(byField)])) if (known.has(fieldId)) await writeLinkField(tx, saved, fieldId, byField[fieldId] ?? []);
    await syncBody(tx, saved);
    await syncDrawing(tx, saved);
    await writeRevision(tx, saved, "restore");
    return saved;
  });
}

/** One board beside the other */
function joined(a: Board | null, b: Board): Board { if (!a?.cards.length) return b; const right = Math.max(...a.cards.map((c) => c.at[0] + c.w)) + 96, left = Math.min(...b.cards.map((c) => c.at[0])); return { ...addCards(a, ...b.cards.map((c) => ({ ...c, at: [c.at[0] - left + right, c.at[1]] as [number, number] }))), lines: [...a.lines, ...b.lines] }; }
/** Adds a note's text to the end of another entry, then trashes the note. */
export async function mergeInto(db: Database | Tx, sourceId: string, targetId: string) {
  if (sourceId === targetId) throw new Error("Choose a different entry to merge into.");
  return db.transaction(async (tx) => {
    const [source, target] = [await getEntry(tx, sourceId), await getEntry(tx, targetId)];
    if (!source || !target) throw new NotFound();
    if ((await within(tx, [sourceId])).includes(targetId)) throw new Error("That page is inside this one, so they can’t be merged.");
    const added = source.body?.content?.length ? source.body.content : [{ type: "paragraph", content: [{ type: "text", text: source.title }] }];
    await saveEntry(tx, targetId, target.version, { body: docOf(...(target.body?.content ?? []), ...added), ...(source.drawing ? { drawing: target.drawing ? { ...target.drawing, layers: [...target.drawing.layers, ...source.drawing.layers] } : source.drawing } : {}), ...(source.board ? { board: joined(target.board, source.board) } : {}) }, "merge");
    const names = async (id: string) => (await tagsOf(tx, [id])).map((t) => t.name);
    await setTags(tx, target.universeId, targetId, [...(await names(targetId)), ...(await names(sourceId))]);
    // Its place on the map goes along, unless the target already has one.
    if (!(await placesOf(tx, targetId)).length) for (const id of await placesOf(tx, sourceId)) await changeMap(tx, target.universeId, { op: "object.save", id, patch: { entryId: targetId } });
    // So do its parts and what it gathers, after the ones already there.
    await tx.update(links).set({ targetId, position: sql`${links.position} + 100000` }).where(and(eq(links.targetId, sourceId), eq(links.origin, "part"), isNull(links.deletedAt)));
    await tx.update(links).set({ sourceId: targetId, position: sql`${links.position} + 100000` }).where(and(eq(links.sourceId, sourceId), eq(links.origin, "pick"), isNull(links.deletedAt)));
    await trashEntries(tx, [sourceId]);
    return target.id;
  });
}
