import { and, asc, eq, isNull } from "drizzle-orm";
import { assets, entries, links } from "@/server/db/schema";
import type { Tx } from "./universe";

/** A page's gathered pictures, in the owner's order. */
export const galleryOf = (db: Tx, id: string) => db.select({ id: links.id, note: links.note, file: assets.id, pageId: entries.id, title: entries.title })
  .from(links).innerJoin(entries, eq(entries.id, links.targetId)).innerJoin(assets, eq(assets.entryId, entries.id))
  .where(and(eq(links.sourceId, id), eq(links.origin, "pick"), eq(links.slot, "gallery"), isNull(links.deletedAt), isNull(entries.deletedAt), eq(assets.kind, "image"))).orderBy(asc(links.position), asc(links.createdAt));
export type Shot = Awaited<ReturnType<typeof galleryOf>>[number];
