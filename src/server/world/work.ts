import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db";
import type { Doc } from "@/lib/doc";
import type { BeatKind } from "@/lib/story";
import type { Slot } from "@/lib/work";
import { assets, entries, entryTypes, flags, links, writingDays } from "@/server/db/schema";
import { briefs, createEntry, linksOf, saveEntry, setLinkField, withCurrentTitles } from "./entries";
import { around, restoreFromTrash, trashEntries, within } from "./parts";
import { NotFound, relationByKey, type Tx } from "./universe";
import type { WorkChange } from "./work-schemas";

const live = isNull(links.deletedAt);

/** A piece and everything in it, without the texts, which are read as they're opened. */
export async function loadWork(db: Tx, universeId: string, id: string) {
  const ids = await within(db, [id]);
  const [rows, all, open, days] = await Promise.all([
    db.select({
      id: entries.id, typeId: entries.typeId, title: entries.title, summary: entries.summary, imageId: entries.imageId, canon: entries.canon, accent: entries.accent, icon: entries.icon, fields: entries.fields, times: entries.times, work: entries.work, words: entries.words, version: entries.version, key: entryTypes.key,
    }).from(entries).innerJoin(entryTypes, eq(entryTypes.id, entries.typeId)).where(and(eq(entries.universeId, universeId), inArray(entries.id, ids), isNull(entries.deletedAt))),
    db.select({ id: links.id, sourceId: links.sourceId, targetId: links.targetId, origin: links.origin, fieldId: links.fieldId, slot: links.slot, note: links.note, spot: links.spot, kind: links.kind, position: links.position }).from(links)
      .where(and(live, sql`((${inArray(links.sourceId, ids)} and ${links.origin} in ('part', 'field', 'pick')) or (${inArray(links.targetId, ids)} and ${links.origin} = 'beat'))`)).orderBy(asc(links.position), asc(links.createdAt), asc(links.id)),
    db.select({ entryId: flags.entryId, n: sql<number>`count(*)::int` }).from(flags).where(and(inArray(flags.entryId, ids), isNull(flags.deletedAt))).groupBy(flags.entryId),
    db.select({ day: writingDays.day, words: sql<number>`sum(${writingDays.words})::int` }).from(writingDays).where(inArray(writingDays.entryId, ids)).groupBy(writingDays.day).orderBy(asc(writingDays.day)),
  ]);
  if (!rows.some((r) => r.id === id)) throw new NotFound();
  const place = new Map(all.filter((l) => l.origin === "part").map((l) => [l.sourceId, l])), pages = await briefs(db, all.flatMap((l) => (l.origin === "part" ? [] : [l.sourceId, l.targetId]))), known = new Map(pages.map((p) => [p.id, p]));
  const files = new Map((pages.length ? await db.select({ id: assets.id, entryId: assets.entryId, kind: assets.kind, credit: assets.credit, creatorId: assets.creatorId, tool: assets.tool }).from(assets).where(inArray(assets.entryId, pages.map((p) => p.id))) : []).map((a) => [a.entryId, a]));
  const makers = new Map((await briefs(db, [...files.values()].flatMap((f) => (f.creatorId ? [f.creatorId] : [])))).map((b) => [b.id, b.title]));
  const linksBy = Map.groupBy(all.filter((l) => l.origin === "field" && l.fieldId && known.has(l.targetId)), (l) => l.sourceId), flagged = new Map(open.map((o) => [o.entryId, o.n]));
  return {
    id, pages, days,
    parts: rows.map((r) => ({
      ...r, parentId: r.id === id ? null : place.get(r.id)?.targetId ?? null, position: place.get(r.id)?.position ?? 0, flags: flagged.get(r.id) ?? 0,
      links: (linksBy.get(r.id) ?? []).reduce<Record<string, string[]>>((o, l) => { (o[l.fieldId!] ??= []).push(l.targetId); return o; }, {}),
    })).sort((a, b) => a.position - b.position),
    picks: all.flatMap((l) => (l.origin === "pick" && l.slot && known.has(l.targetId) ? [{ id: l.id, sourceId: l.sourceId, targetId: l.targetId, slot: l.slot as Slot, note: l.note, spot: l.spot, file: (() => { const f = files.get(l.targetId); return f ? { id: f.id, kind: f.kind, by: f.credit === "creator" ? makers.get(f.creatorId ?? "") ?? "A creator" : f.credit === "ai" ? f.tool || "An AI tool" : "Me" } : null; })() }] : [])),
    beats: all.flatMap((l) => { const source = known.get(l.sourceId); return l.origin === "beat" && l.kind && source ? [{ id: l.id, partId: l.targetId, kind: l.kind as BeatKind, spot: l.spot, note: l.note, source }] : []; }),
  };
}
export type WorkData = Awaited<ReturnType<typeof loadWork>>;
export type WorkPart = WorkData["parts"][number];
export type WorkPick = WorkData["picks"][number];
export type WorkBeat = WorkData["beats"][number];

/** The text of everything in a piece, by part. */
export async function workTexts(db: Tx, id: string): Promise<Record<string, Doc | null>> {
  const ids = await within(db, [id]), rows = await db.select({ id: entries.id, body: entries.body }).from(entries).where(and(inArray(entries.id, ids), isNull(entries.deletedAt)));
  return Object.fromEntries(await Promise.all(rows.map(async (r) => [r.id, await withCurrentTitles(db, r.body)] as const)));
}

/** Puts a part at a place among the others there, and numbers them all again. */
async function seat(tx: Tx, universeId: string, id: string, parentId: string, index: number) {
  const old = await tx.select({ id: links.id, targetId: links.targetId }).from(links).where(and(eq(links.sourceId, id), eq(links.origin, "part"), live));
  // Locked in one order, so two moves at once wait for each other instead of numbering the same places twice.
  const homes = [...new Set([parentId, ...old.map((o) => o.targetId)])].sort();
  const found = await tx.select({ id: entries.id }).from(entries).where(and(inArray(entries.id, homes), isNull(entries.deletedAt))).orderBy(asc(entries.id)).for("update");
  if (!found.some((f) => f.id === parentId)) throw new NotFound("What you’re moving this into");
  if (parentId === id || (await around(tx, parentId)).includes(id)) throw new NotFound("A place inside itself");
  let link = old[0]?.id;
  if (link) await tx.update(links).set({ targetId: parentId }).where(eq(links.id, link));
  else [{ id: link }] = await tx.insert(links).values({ universeId, sourceId: id, targetId: parentId, relationTypeId: (await relationByKey(tx, universeId, "part_of")).id, origin: "part" }).returning({ id: links.id });
  for (const home of homes) {
    const there = (await tx.select({ id: links.id, live: sql<boolean>`exists(select 1 from ${entries} e where e.id = ${links.sourceId} and e.deleted_at is null)` }).from(links).where(and(eq(links.targetId, home), eq(links.origin, "part"), live)).orderBy(asc(links.position), asc(links.createdAt), asc(links.id))).filter((l) => l.id !== link);
    if (home === parentId) {
      // The place is counted among what can be seen; parts in the trash keep theirs beside their neighbors.
      const seen = there.filter((l) => l.live), before = seen[index]; there.splice(before ? there.indexOf(before) : there.length, 0, { id: link, live: true });
    }
    if (there.length) await tx.execute(sql`update ${links} set position = o.n - 1 from unnest(array[${sql.join(there.map((l) => sql`${l.id}`), sql`, `)}]::uuid[]) with ordinality as o(id, n) where ${links}.id = o.id and ${links}.position <> o.n - 1`);
  }
}

export async function changeWork(db: Database | Tx, universeId: string, c: WorkChange) {
  await db.transaction(async (tx) => {
    const mine = async (id: string) => { const [e] = await tx.select().from(entries).where(and(eq(entries.id, id), eq(entries.universeId, universeId), isNull(entries.deletedAt))); if (!e) throw new NotFound(); return e; };
    const last = async (id: string, origin: "part" | "pick", slot?: string) => (await tx.select({ n: sql<number>`coalesce(max(${links.position}), -1)::int + 1` }).from(links).where(and(eq(origin === "part" ? links.targetId : links.sourceId, id), eq(links.origin, origin), slot ? eq(sql`${links.slot}`, slot) : undefined)))[0].n;
    switch (c.op) {
      case "part.add": {
        await mine(c.parentId);
        const [known] = await tx.select({ id: entries.id }).from(entries).where(eq(entries.id, c.id));
        if (known) return;
        const [type] = await tx.select({ id: entryTypes.id }).from(entryTypes).where(and(eq(entryTypes.universeId, universeId), eq(entryTypes.key, c.type), isNull(entryTypes.deletedAt)));
        if (!type) throw new NotFound("That kind of part");
        const made = await createEntry(tx, { id: c.id, universeId, typeId: type.id, title: c.title, body: c.body, fields: c.fields });
        let version = made.version;
        for (const [fieldId, ids] of Object.entries(c.links ?? {})) { const saved = await setLinkField(tx, c.id, version, fieldId, ids); if (saved.ok) version = saved.version; }
        return seat(tx, universeId, c.id, c.parentId, c.index ?? 100_000);
      }
      case "parts.add": {
        // Holding the page keeps two lists from taking the same places.
        const [home] = await tx.select({ id: entries.id }).from(entries).where(and(eq(entries.id, c.parentId), eq(entries.universeId, universeId), isNull(entries.deletedAt))).for("update");
        const [type] = await tx.select({ id: entryTypes.id }).from(entryTypes).where(and(eq(entryTypes.universeId, universeId), eq(entryTypes.key, c.type), isNull(entryTypes.deletedAt)));
        if (!home) throw new NotFound();
        if (!type) throw new NotFound("That kind of part");
        const known = new Set((await tx.select({ id: entries.id }).from(entries).where(inArray(entries.id, c.items.map((i) => i.id)))).map((e) => e.id)), fresh = c.items.filter((i) => !known.has(i.id));
        if (!fresh.length) return;
        for (const i of fresh) await createEntry(tx, { id: i.id, universeId, typeId: type.id, title: i.title, summary: i.summary, fields: i.fields });
        const from = await last(c.parentId, "part"), relationTypeId = (await relationByKey(tx, universeId, "part_of")).id;
        await tx.insert(links).values(fresh.map((i, n) => ({ universeId, sourceId: i.id, targetId: c.parentId, relationTypeId, origin: "part" as const, position: from + n })));
        return;
      }
      case "part.move": await mine(c.id); return seat(tx, universeId, c.id, c.parentId, c.index);
      case "part.copy": {
        const from = await mine(c.id), [at] = await tx.select({ parentId: links.targetId, position: links.position }).from(links).where(and(eq(links.sourceId, c.id), eq(links.origin, "part"), live));
        if (!at) throw new NotFound("What this belongs to");
        if ((await tx.select({ id: entries.id }).from(entries).where(eq(entries.id, c.newId))).length) return;
        const { summary, body, fields, times, accent, icon, imageId, work, authorNotes, aliases, canon, typeId } = from;
        const made = await createEntry(tx, { id: c.newId, universeId, typeId, title: c.title, summary, body, fields, times, accent, icon, work, authorNotes, aliases, canon, useTemplate: false });
        let version = made.version;
        if (imageId) { const saved = await saveEntry(tx, c.newId, version, { imageId }); if (saved.ok) version = saved.version; }
        for (const [fieldId, list] of Map.groupBy((await linksOf(tx, c.id)).filter((l) => l.outgoing && l.origin === "field" && l.fieldId), (l) => l.fieldId!)) { const saved = await setLinkField(tx, c.newId, version, fieldId, list.map((l) => l.entry.id)); if (saved.ok) version = saved.version; }
        for (const p of await tx.select().from(links).where(and(eq(links.sourceId, c.id), eq(links.origin, "pick"), live))) await tx.insert(links).values({ universeId, sourceId: c.newId, targetId: p.targetId, relationTypeId: p.relationTypeId, origin: "pick", slot: p.slot, note: p.note, spot: p.spot, position: p.position });
        const beside = await tx.select({ id: links.sourceId }).from(links).innerJoin(entries, eq(entries.id, links.sourceId)).where(and(eq(links.targetId, at.parentId), eq(links.origin, "part"), live, isNull(entries.deletedAt))).orderBy(asc(links.position), asc(links.createdAt), asc(links.id));
        return seat(tx, universeId, c.newId, at.parentId, beside.findIndex((b) => b.id === c.id) + 1);
      }
      case "part.remove": await mine(c.id); return trashEntries(tx, [c.id]);
      case "part.restore": return restoreFromTrash(tx, c.id);
      case "pick.add": {
        await mine(c.sourceId);
        const targetId = c.targetId ?? (c.assetId ? (await tx.select({ id: assets.entryId }).from(assets).where(eq(assets.id, c.assetId)))[0]?.id : undefined);
        if (!targetId) throw new NotFound("What you’re adding");
        await mine(targetId);
        await tx.insert(links).values({ id: c.id, universeId, sourceId: c.sourceId, targetId, relationTypeId: (await relationByKey(tx, universeId, "gathers")).id, origin: "pick", slot: c.slot, note: c.note ?? "", spot: c.spot ?? "", position: await last(c.sourceId, "pick", c.slot) }).onConflictDoNothing();
        return;
      }
      case "pick.save": { const { note, spot } = c; if (note !== undefined || spot !== undefined) await tx.update(links).set({ note, spot }).where(and(eq(links.id, c.id), eq(links.origin, "pick"), live)); return; }
      case "pick.order": if (c.ids.length) await tx.execute(sql`update ${links} set position = o.n - 1 from unnest(array[${sql.join(c.ids.map((i) => sql`${i}`), sql`, `)}]::uuid[]) with ordinality as o(id, n) where ${links}.id = o.id and ${links}.origin = 'pick' and ${links}.source_id = ${c.sourceId} and ${links}.slot = ${c.slot}`); return;
      case "pick.remove": case "pick.restore": await tx.update(links).set({ deletedAt: c.op === "pick.remove" ? new Date() : null }).where(and(eq(links.id, c.id), eq(links.origin, "pick")));
    }
  });
}
