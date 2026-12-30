import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, getPresentingDb } from "@/server/db";
import { PRESENTING_COOKIE } from "@/lib/panels";
import { requireOwner } from "@/server/guard";
import { getRelations, getTypes, getUniverse } from "./universe";

/** The current universe, for pages and actions. Checks the owner again, so no read can skip it. */
export const here = cache(async () => {
  await requireOwner();
  // The universe is looked up on the ordinary connection, because the first visit after an update may add to it.
  const whole = getDb(), universeId = (await getUniverse(whole)).id, presenting = await presentingHere();
  return { db: presenting ? getPresentingDb() : whole, universeId, presenting };
});
/** Whether this visit is in presentation mode. */
export const presentingHere = cache(async () => (await cookies()).get(PRESENTING_COOKIE)?.value === "1");
/** For the owner's own tools: an audience is taken Home instead. */
export async function notForAnAudience() { if (await presentingHere()) redirect("/"); }
export const typesHere = cache(async () => { const { db, universeId } = await here(); return getTypes(db, universeId); });
export const relationsHere = cache(async () => { const { db, universeId } = await here(); return getRelations(db, universeId); });
