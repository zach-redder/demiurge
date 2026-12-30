import { inArray } from "drizzle-orm";
import { formatDate, startOf } from "@/lib/calendar";
import { inReleaseOrder, releaseYear } from "@/lib/slate";
import { agesIn, inStoryOrder, placementOf, warningsFor } from "@/lib/threads";
import { entries } from "@/server/db/schema";
import { briefs, type Brief } from "./entries";
import { productionOf } from "./production";
import { chronology, storyData, type Piece } from "./stories";
import type { Tx } from "./universe";

export type PieceLine = Brief & { medium: string; release: string | null; stage: string; storyAt: number | null };
const line = (p: Piece, storyAt: number | null): PieceLine => ({ id: p.id, title: p.title, summary: p.summary, canon: p.canon, accent: p.accent, icon: p.icon, imageId: p.imageId, typeId: p.typeId, updatedAt: p.updatedAt, pinnedAt: p.pinnedAt, medium: p.medium, release: p.release, stage: p.stage, storyAt });

/** What a story page shows beyond its own text. Null for pages with no part in the timelines. */
export async function storyView(db: Tx, universeId: string, id: string, key: string) {
  if (!["piece", "thread", "reveal", "series", "phase", "convergence"].includes(key)) return null;
  const s = await storyData(db, universeId), c = s.calendar, lines = new Map(s.pieces.map((p) => [p.id, line(p, startOf(c, p.times.from))]));
  if (key === "piece") {
    const piece = s.pieces.find((p) => p.id === id);
    if (!piece) return null;
    const [{ items }, people, production] = await Promise.all([
      chronology(db, universeId, null), piece.cast.length ? db.select({ id: entries.id, times: entries.times }).from(entries).where(inArray(entries.id, piece.cast)) : [], productionOf(db, universeId, id),
    ]);
    const place = placementOf(c, piece.times, items.filter((i) => i.key === "event")), named = new Map((await briefs(db, piece.cast)).map((b) => [b.id, b]));
    return {
      kind: "piece" as const, production, year: piece.release ? releaseYear(piece.release, s.pieces) : null,
      era: place ? c.eras.find((e) => e.id === place.era)?.title ?? null : null, after: place?.after ?? null, starts: formatDate(c, piece.times.from),
      cast: people.flatMap((p) => { const b = named.get(p.id), age = agesIn(c, p.times, piece.times); return b && age ? [{ ...b, age }] : []; }),
      beats: [...s.threads, ...s.reveals].flatMap(({ beats, ...source }) => beats.filter((b) => b.pieceId === id).map((b) => ({ ...b, source }))),
    };
  }
  if (key === "thread" || key === "reveal") {
    const me = (key === "thread" ? s.threads : s.reveals).find((t) => t.id === id);
    if (!me) return null;
    return { kind: "beats" as const, of: key, beats: me.beats.map((b) => ({ ...b, piece: lines.get(b.pieceId)! })), warnings: key === "thread" ? warningsFor(me.beats, s.pieces.filter((p) => p.canon !== "Retired")) : [] };
  }
  const mine = s.pieces.filter((p) => (key === "series" ? p.seriesIds.includes(id) : key === "phase" ? p.phaseId === id : s.convergences.find((x) => x.id === id)?.pieces.includes(p.id)));
  const order = [...inReleaseOrder(mine), ...mine.filter((p) => !p.release)];
  return { kind: "pieces" as const, pieces: order.map((p) => lines.get(p.id)!), story: inStoryOrder(c, mine).map((p) => p.id) };
}
export type StoryView = NonNullable<Awaited<ReturnType<typeof storyView>>>;
