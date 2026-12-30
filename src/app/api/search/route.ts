import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { filtersFrom } from "@/server/world/schemas";
import { searchEntries } from "@/server/world/search";
import { getUniverse } from "@/server/world/universe";

export const GET = ownerRoute(async (request: Request) => {
  const db = getDb(), p = new URL(request.url).searchParams, whole = (k: string, or: number) => { const n = Number(p.get(k)); return Number.isInteger(n) && n > 0 ? n : or; };
  const filters = filtersFrom(Object.fromEntries([...new Set(p.keys())].map((k) => [k, p.getAll(k)])));
  return Response.json(await searchEntries(db, (await getUniverse(db)).id, { ...filters, limit: whole("limit", 20), offset: whole("offset", 0) }));
});
