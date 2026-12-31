import { and, asc, eq, inArray, isNull, notInArray } from "drizzle-orm";
import { pagesOn, type Board } from "@/lib/board";
import { links, relationTypes, typeFields } from "@/server/db/schema";
import { briefs, getEntry, type Brief } from "./entries";
import { NotFound, type Tx } from "./universe";

/** A connection that is already true, between two pages on the board */
export type RealLink = { id: string; from: string; to: string; relationId: string; /** Reads from `from` to `to` */ name: string; /** Made by hand, so it can be taken away here */ manual: boolean };
export type BoardData = { id: string; title: string; version: number; board: Board | null; pages: Brief[]; real: RealLink[] };

/** A board, the pages on it, and what the world already knows about them. Mentions are left out: they'd draw a line between nearly everything. */
export async function boardOf(db: Tx, id: string): Promise<BoardData> {
  const e = await getEntry(db, id); if (!e) throw new NotFound("That board");
  const pages = await briefs(db, pagesOn(e.board)), on = pages.map((p) => p.id);
  const rows = on.length < 2 ? [] : await db.select({ id: links.id, from: links.sourceId, to: links.targetId, relationId: links.relationTypeId, origin: links.origin, name: relationTypes.name, inverse: relationTypes.inverse, options: typeFields.options }).from(links).innerJoin(relationTypes, eq(relationTypes.id, links.relationTypeId)).leftJoin(typeFields, eq(typeFields.id, links.fieldId))
    .where(and(inArray(links.sourceId, on), inArray(links.targetId, on), isNull(links.deletedAt), notInArray(links.origin, ["mention", "pin", "pick"]))).orderBy(asc(links.createdAt));
  return { id, title: e.title, version: e.version, board: e.board, pages, real: rows.map(({ origin, inverse, options, name, ...r }) => ({ ...r, name: options?.inverse ? inverse : name, manual: origin === "manual" })) };
}
