"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import type { Calendar } from "@/lib/calendar";
import { currencies } from "@/lib/money";
import { isWhen } from "@/lib/release";
import { beatKinds, commissionStatuses, taskStatuses, type BeatKind, type TaskStatus } from "@/lib/story";
import { ownerAction } from "@/server/guard";
import { here } from "@/server/world/context";
import { createEntry } from "@/server/world/entries";
import * as p from "@/server/world/production";
import * as s from "@/server/world/schemas";
import { addBeat, addPiece, removeBeat, restoreBeat, saveBeat } from "@/server/world/stories";
import { getCalendar, saveCalendar, typeByKey } from "@/server/world/universe";

const beat = z.object({ pieceId: s.id, kind: z.enum(Object.keys(beatKinds) as [BeatKind, ...BeatKind[]]), spot: z.string().max(300), note: z.string().max(4000) });
const task = z.object({ title: z.string().trim().min(1).max(500), dueOn: s.day.nullable(), creatorId: s.id.nullable(), status: z.enum(Object.keys(taskStatuses) as [TaskStatus, ...TaskStatus[]]) });
const commission = z.object({ ask: z.string().trim().min(1).max(2000), creatorId: s.id.nullable(), amount: z.number().int().min(0).max(2_000_000_000), currency: z.enum(currencies), status: z.enum(commissionStatuses), dueOn: s.day.nullable(), note: z.string().max(4000) });

export const updateCalendar = ownerAction(async (input: Calendar) => { const { db, universeId } = await here(); await saveCalendar(db, universeId, s.calendar.parse(input)); refresh(); });
/** An era is a page of its own; this makes the page and puts it last in the calendar. */
export const createEra = ownerAction(async (title: string) => {
  const { db, universeId } = await here(), name = z.string().trim().min(1).max(200).parse(title);
  await db.transaction(async (tx) => {
    const era = await createEntry(tx, { universeId, typeId: (await typeByKey(tx, universeId, "era")).id, title: name }), { eras, ...rest } = await getCalendar(tx, universeId);
    // Only the last era can be open, so the one before it gets a length to start from.
    await saveCalendar(tx, universeId, { ...rest, eras: [...eras.map(({ id, years, countsDown }) => ({ id, years: years ?? 100, countsDown })), { id: era.id, years: null }] });
  });
  refresh();
});

export const createPiece = ownerAction(async (input: { title: string; release: string | null; phaseId: string | null; medium: string | null }) => {
  const { db, universeId } = await here();
  const id = await addPiece(db, universeId, z.object({ title: z.string().trim().min(1).max(500), release: z.string().refine(isWhen, "Not a date").nullable(), phaseId: s.id.nullable(), medium: z.string().max(120).nullable() }).parse(input));
  refresh();
  return id;
});
export const createBeat = ownerAction(async (sourceId: string, input: z.infer<typeof beat>) => { const { db, universeId } = await here(), id = await addBeat(db, universeId, { sourceId: s.id.parse(sourceId), ...beat.parse(input) }); refresh(); return id; });
export const updateBeat = ownerAction(async (id: string, input: z.infer<typeof beat>) => { const { db, universeId } = await here(); await saveBeat(db, universeId, s.id.parse(id), beat.parse(input)); refresh(); });
export const deleteBeat = ownerAction(async (id: string) => { const { db } = await here(); await removeBeat(db, s.id.parse(id)); refresh(); });
export const bringBackBeat = ownerAction(async (id: string) => { const { db } = await here(); await restoreBeat(db, s.id.parse(id)); refresh(); });

export const createTask = ownerAction(async (entryId: string, input: z.infer<typeof task>) => { const { db, universeId } = await here(), id = await p.addTask(db, universeId, s.id.parse(entryId), task.parse(input)); refresh(); return id; });
export const updateTask = ownerAction(async (id: string, input: Partial<z.infer<typeof task>>) => { const { db } = await here(); await p.saveTask(db, s.id.parse(id), task.partial().parse(input)); refresh(); });
export const deleteTask = ownerAction(async (id: string, gone: boolean) => { const { db } = await here(); await p.removeTask(db, s.id.parse(id), z.boolean().parse(gone)); refresh(); });
export const createCommission = ownerAction(async (entryId: string, input: z.infer<typeof commission>) => { const { db, universeId } = await here(), id = await p.addCommission(db, universeId, s.id.parse(entryId), commission.parse(input)); refresh(); return id; });
export const updateCommission = ownerAction(async (id: string, input: Partial<z.infer<typeof commission>>) => { const { db, universeId } = await here(); await p.saveCommission(db, universeId, s.id.parse(id), commission.partial().parse(input)); refresh(); });
export const deleteCommission = ownerAction(async (id: string, gone: boolean) => { const { db } = await here(); await p.removeCommission(db, s.id.parse(id), z.boolean().parse(gone)); refresh(); });
export const deliverFiles = ownerAction(async (id: string, assetIds: string[]) => { const { db } = await here(); await p.deliver(db, s.id.parse(id), z.array(s.id).max(200).parse(assetIds)); refresh(); });
export const removeDelivery = ownerAction(async (assetId: string) => { const { db } = await here(); await p.undeliver(db, s.id.parse(assetId)); refresh(); });
