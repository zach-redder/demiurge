import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import type { CommissionStatus, TaskStatus } from "@/lib/story";
import { assets, commissions, entries, links, tasks } from "@/server/db/schema";
import { addLink, briefs } from "./entries";
import { NotFound, relationByKey, type Tx } from "./universe";

export type TaskInput = { title: string; dueOn: string | null; creatorId: string | null; status: TaskStatus };
export type CommissionInput = { ask: string; creatorId: string | null; amount: number; currency: string; status: CommissionStatus; dueOn: string | null; note: string };

const live = isNull(entries.deletedAt);
const exists = async (db: Tx, id: string) => { if (!(await briefs(db, [id])).length) throw new NotFound(); };

export async function addTask(db: Tx, universeId: string, entryId: string, input: TaskInput) {
  await exists(db, entryId);
  return (await db.insert(tasks).values({ universeId, entryId, ...input }).returning())[0].id;
}
export const saveTask = (db: Tx, id: string, input: Partial<TaskInput>) => db.update(tasks).set(input).where(and(eq(tasks.id, id), isNull(tasks.deletedAt)));
export const removeTask = (db: Tx, id: string, gone = true) => db.update(tasks).set({ deletedAt: gone ? new Date() : null }).where(eq(tasks.id, id));

/** Whoever is asked to make something for a piece is credited on it, as a link like any other. */
async function credit(db: Tx, universeId: string, creatorId: string | null, pieceId: string, ask: string) {
  if (!creatorId) return;
  const relation = await relationByKey(db, universeId, "worked_on");
  const [there] = await db.select({ id: links.id }).from(links).where(and(eq(links.sourceId, creatorId), eq(links.targetId, pieceId), eq(links.relationTypeId, relation.id), isNull(links.deletedAt)));
  if (!there) await addLink(db, { universeId, sourceId: creatorId, targetId: pieceId, relationTypeId: relation.id, note: ask.slice(0, 200) });
}
export async function addCommission(db: Tx, universeId: string, entryId: string, input: CommissionInput) {
  await exists(db, entryId);
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(commissions).values({ universeId, entryId, ...input }).returning();
    await credit(tx, universeId, input.creatorId, entryId, input.ask);
    return row.id;
  });
}
export async function saveCommission(db: Tx, universeId: string, id: string, input: Partial<CommissionInput>) {
  await db.transaction(async (tx) => {
    const [row] = await tx.update(commissions).set(input).where(and(eq(commissions.id, id), isNull(commissions.deletedAt))).returning();
    if (!row) throw new NotFound("That commission");
    if (!input.creatorId) return;
    await credit(tx, universeId, row.creatorId, row.entryId, row.ask);
    await tx.update(assets).set({ creatorId: row.creatorId }).where(eq(assets.commissionId, id));
  });
}
export const removeCommission = (db: Tx, id: string, gone = true) => db.update(commissions).set({ deletedAt: gone ? new Date() : null }).where(eq(commissions.id, id));

/** Files that arrived for a commission: credited to its creator, and marked as delivered. */
export async function deliver(db: Tx, id: string, assetIds: string[]) {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(commissions).where(and(eq(commissions.id, id), isNull(commissions.deletedAt))).for("update");
    if (!row) throw new NotFound("That commission");
    if (assetIds.length) await tx.update(assets).set({ commissionId: id, ...(row.creatorId ? { credit: "creator" as const, creatorId: row.creatorId } : {}) }).where(and(inArray(assets.id, assetIds), isNull(assets.deletedAt)));
    if (row.status === "Briefed" || row.status === "In progress") await tx.update(commissions).set({ status: "Delivered" }).where(eq(commissions.id, id));
  });
}
export const undeliver = (db: Tx, assetId: string) => db.update(assets).set({ commissionId: null }).where(eq(assets.id, assetId));

/** Tasks and commissions, for one piece or, with only what's open, for all of them. */
export async function productionOf(db: Tx, universeId: string, entryId?: string) {
  const [taskRows, commissionRows] = await Promise.all([
    db.select({ task: tasks }).from(tasks).innerJoin(entries, eq(entries.id, tasks.entryId))
      .where(and(eq(tasks.universeId, universeId), isNull(tasks.deletedAt), live, entryId ? eq(tasks.entryId, entryId) : ne(tasks.status, "done"))).orderBy(sql`${tasks.status} = 'done'`, sql`${tasks.dueOn} asc nulls last`, asc(tasks.createdAt)),
    db.select({ commission: commissions }).from(commissions).innerJoin(entries, eq(entries.id, commissions.entryId))
      .where(and(eq(commissions.universeId, universeId), isNull(commissions.deletedAt), live, entryId ? eq(commissions.entryId, entryId) : undefined)).orderBy(sql`${commissions.status} = 'Paid'`, sql`${commissions.dueOn} asc nulls last`, desc(commissions.createdAt)),
  ]);
  const ids = commissionRows.map((r) => r.commission.id);
  const files = ids.length ? await db.select({ id: assets.id, entryId: assets.entryId, commissionId: assets.commissionId, kind: assets.kind, title: entries.title }).from(assets).innerJoin(entries, eq(entries.id, assets.entryId)).where(and(inArray(assets.commissionId, ids), live)) : [];
  const pages = await briefs(db, [...taskRows.flatMap((r) => [r.task.entryId, r.task.creatorId]), ...commissionRows.flatMap((r) => [r.commission.entryId, r.commission.creatorId])].filter((x): x is string => Boolean(x)));
  return { tasks: taskRows.map((r) => r.task), commissions: commissionRows.map((r) => ({ ...r.commission, files: files.filter((f) => f.commissionId === r.commission.id) })), pages };
}
export type Production = Awaited<ReturnType<typeof productionOf>>;
