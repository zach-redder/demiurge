"use server";

import { and, eq, isNull } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { docOf, paragraph } from "@/lib/doc";
import type { WorldDate } from "@/lib/calendar";
import type { ViewFilters } from "@/lib/world";
import { entries, savedViews } from "@/server/db/schema";
import { ownerAction } from "@/server/guard";
import { deleteFile } from "@/server/storage";
import { createVideo, BadFile, saveCredits, type CreditPatch } from "@/server/world/assets";
import { here } from "@/server/world/context";
import * as e from "@/server/world/entries";
import { addFlag, resolveFlag } from "@/server/world/flags";
import { undoImport } from "@/server/world/import";
import * as s from "@/server/world/schemas";
import { NotFound, typeByKey } from "@/server/world/universe";

const ids = z.array(s.id).min(1).max(5000);

export const createPage = ownerAction(async (input: { typeId: string; title: string; stub?: boolean }) => {
  const { typeId, title, stub } = z.object({ typeId: s.id, title: z.string().max(500), stub: z.boolean().optional() }).parse(input), { db, universeId } = await here();
  const entry = await e.createEntry(db, { universeId, typeId, title, ...(stub ? { canon: "Brainstorm", useTemplate: false } : {}) });
  return { id: entry.id, title: entry.title };
});

/** Catches an idea. The first line becomes the title; every line is kept in the body. */
export const capture = ownerAction(async (input: { text: string; tags: string[]; linkIds: string[]; imageIds: string[] }) => {
  const { text, tags, linkIds, imageIds } = z.object({ text: z.string().max(100_000), tags: z.array(z.string().max(100)).max(50), linkIds: z.array(s.id).max(50), imageIds: z.array(s.id).max(50) }).parse(input);
  const { db, universeId } = await here(), linked = await e.briefs(db, linkIds), lines = text.trim().split(/\n+/).filter((l) => l.trim());
  const body = docOf(
    ...lines.map(paragraph), ...imageIds.map((assetId) => ({ type: "image", attrs: { assetId } })),
    ...(linked.length ? [{ type: "paragraph", content: linked.flatMap((l, i) => [...(i ? [{ type: "text", text: ", " }] : []), { type: "mention", attrs: { id: l.id, title: l.title } }]) }] : []),
  );
  const title = lines[0]?.trim() ?? "";
  const id = await db.transaction(async (tx) => {
    const note = await e.createEntry(tx, { universeId, typeId: (await typeByKey(tx, universeId, "inbox")).id, title: title.length > 80 ? `${title.slice(0, 80).replace(/\s+\S*$/, "")}…` : title || "Photo", body });
    await e.setTags(tx, universeId, note.id, tags);
    return note.id;
  });
  refresh();
  return id;
});

/** Turns a note into another type, keeping its text, links and history. */
export const changeType = ownerAction(async (entryId: string, typeId: string) => {
  const { db, universeId } = await here(), entry = await e.getEntry(db, s.id.parse(entryId));
  if (!entry) throw new NotFound();
  const inbox = await typeByKey(db, universeId, "inbox"), fromInbox = entry.typeId === inbox.id, brainstorm = await typeByKey(db, universeId, "brainstorm");
  const result = await e.saveEntry(db, entryId, entry.version, { typeId: s.id.parse(typeId), ...(fromInbox && typeId !== brainstorm.id ? { canon: "Draft" } : {}) });
  refresh();
  return result.ok;
});
export const mergePage = ownerAction(async (sourceId: string, targetId: string) => { const { db } = await here(); await e.mergeInto(db, s.id.parse(sourceId), s.id.parse(targetId)); refresh(); });
export const savePageTags = ownerAction(async (entryId: string, tags: string[]) => { const { db, universeId } = await here(); await e.setTags(db, universeId, s.id.parse(entryId), z.array(z.string().max(100)).max(200).parse(tags)); refresh(); });
export const pinPage = ownerAction(async (entryId: string, on: boolean) => { const { db } = await here(); await db.update(entries).set({ pinnedAt: on ? new Date() : null }).where(eq(entries.id, s.id.parse(entryId))); refresh(); });

export const trashPages = ownerAction(async (list: string[]) => { const { db } = await here(); await e.trashEntries(db, ids.parse(list)); refresh(); });
export const restorePages = ownerAction(async (list: string[]) => { const { db } = await here(); for (const id of ids.parse(list)) await e.restoreFromTrash(db, id); refresh(); });
/** Deletes for good. Only works on what is already in the trash. */
export const deleteForever = ownerAction(async (list: string[]) => {
  const { db } = await here();
  await Promise.allSettled((await e.purge(db, { ids: ids.parse(list) })).map(deleteFile));
  refresh();
});
export const restoreVersion = ownerAction(async (revisionId: string) => { const { db } = await here(), saved = await e.restoreRevision(db, s.id.parse(revisionId)); refresh(); return saved.version; });

export const linkPages = ownerAction(async (input: { sourceId: string; targetId: string; relationTypeId: string; note: string; backwards: boolean }) => {
  const { backwards, sourceId, targetId, ...rest } = z.object({ sourceId: s.id, targetId: s.id, relationTypeId: s.id, note: z.string().max(1000), backwards: z.boolean() }).parse(input), { db, universeId } = await here();
  const link = await e.addLink(db, { universeId, ...rest, ...(backwards ? { sourceId: targetId, targetId: sourceId } : { sourceId, targetId }) });
  refresh(); return link;
});
export const unlinkPages = ownerAction(async (linkId: string) => { const { db } = await here(); await e.removeLink(db, s.id.parse(linkId)); refresh(); });
export const relinkPages = ownerAction(async (linkId: string) => { const { db } = await here(), id = await e.restoreLink(db, s.id.parse(linkId)); refresh(); return id; });
export const describeConnection = ownerAction(async (linkId: string, about: { note: string; starts: WorldDate | null; ends: WorldDate | null }) => {
  const { db } = await here();
  await e.describeLink(db, s.id.parse(linkId), z.object({ note: z.string().max(1000), starts: s.worldDate.nullable(), ends: s.worldDate.nullable() }).parse(about));
  refresh();
});

export const flagSpot = ownerAction(async (input: Parameters<typeof addFlag>[1]) => { const { db } = await here(), flag = await addFlag(db, s.flag.parse(input)); refresh(); return flag; });
export const clearFlag = ownerAction(async (flagId: string) => { const { db } = await here(); await resolveFlag(db, s.id.parse(flagId)); refresh(); });

export const addVideo = ownerAction(async (url: string) => {
  const { db, universeId } = await here();
  try { return { id: (await createVideo(db, universeId, z.string().max(2000).parse(url))).id }; } catch (error) { if (error instanceof BadFile) return { error: error.message }; throw error; }
});
export const saveAssetCredits = ownerAction(async (assetId: string, patch: CreditPatch) => { const { db } = await here(); await saveCredits(db, s.id.parse(assetId), s.creditPatch.parse(patch)); refresh(); });

export const saveView = ownerAction(async (input: { name: string; filters: ViewFilters; pin: boolean }) => {
  const { name, filters, pin } = z.object({ name: z.string().trim().min(1).max(100), filters: s.filters, pin: z.boolean() }).parse(input), { db, universeId } = await here();
  await db.insert(savedViews).values({ universeId, name, filters, pinnedAt: pin ? new Date() : null });
  refresh();
});
export const pinView = ownerAction(async (viewId: string, on: boolean) => { const { db } = await here(); await db.update(savedViews).set({ pinnedAt: on ? new Date() : null }).where(eq(savedViews.id, s.id.parse(viewId))); refresh(); });
export const removeView = ownerAction(async (viewId: string) => { const { db } = await here(); await db.update(savedViews).set({ deletedAt: new Date() }).where(and(eq(savedViews.id, s.id.parse(viewId)), isNull(savedViews.deletedAt))); refresh(); });
export const undoImportBatch = ownerAction(async (batchId: string) => { const { db, universeId } = await here(), n = await undoImport(db, universeId, s.id.parse(batchId)); refresh(); return n; });
