import type { Drawing } from "@/lib/chart";
import { pinsIn } from "@/lib/chart";
import { briefs, getEntry, type Brief } from "./entries";
import { NotFound, type Tx } from "./universe";

export type ChartData = { id: string; title: string; version: number; drawing: Drawing | null; pages: Brief[] };
/** A map and the pages its pins stand for. Pages in the trash are left out, so their pins say so. */
export async function chartOf(db: Tx, id: string): Promise<ChartData> {
  const e = await getEntry(db, id); if (!e) throw new NotFound("That map");
  return { id, title: e.title, version: e.version, drawing: e.drawing, pages: await briefs(db, pinsIn(e.drawing)) };
}
