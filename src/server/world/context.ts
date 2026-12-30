import "server-only";
import { cache } from "react";
import { getDb } from "@/server/db";
import { requireOwner } from "@/server/guard";
import { getRelations, getTypes, getUniverse } from "./universe";

/** The current universe, for pages and actions. Checks the owner again, so no read can skip it. */
export const here = cache(async () => { await requireOwner(); const db = getDb(); return { db, universeId: (await getUniverse(db)).id }; });
export const typesHere = cache(async () => { const { db, universeId } = await here(); return getTypes(db, universeId); });
export const relationsHere = cache(async () => { const { db, universeId } = await here(); return getRelations(db, universeId); });
