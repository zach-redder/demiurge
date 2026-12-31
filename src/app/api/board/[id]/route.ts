import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { boardOf } from "@/server/world/board";
import { id } from "@/server/world/schemas";

/** One idea board with its pages and the connections already between them. */
export const GET = ownerRoute(async (_: Request, { params }: { params: Promise<{ id: string }> }) => Response.json(await boardOf(getDb(), id.parse((await params).id))));
