import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { strangers } from "@/server/world/names";
import { getUniverse } from "@/server/world/universe";

/** Two pages with no link between them. */
export const GET = ownerRoute(async (request: Request) => { const db = getDb(); return Response.json({ pair: await strangers(db, (await getUniverse(db)).id, (new URL(request.url).searchParams.get("seed") ?? "").slice(0, 100)) }); });
