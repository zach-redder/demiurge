import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { namesOf } from "@/server/world/names";
import { id } from "@/server/world/schemas";
import { getUniverse } from "@/server/world/universe";

/** Names and words to learn from. The new names themselves are made in the browser. */
export const GET = ownerRoute(async (request: Request) => {
  const q = new URL(request.url).searchParams, db = getDb(), language = q.get("language");
  return Response.json(await namesOf(db, (await getUniverse(db)).id, { typeIds: id.array().max(200).parse(q.getAll("type")), languageId: language ? id.parse(language) : null }));
});
