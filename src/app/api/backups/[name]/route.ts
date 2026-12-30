import { isPresenting } from "@/server/db";
import { failure, ownerRoute } from "@/server/guard";
import { NotFound } from "@/server/world/universe";
import { readBackup } from "@/server/world/backup";

export const GET = ownerRoute(async (_: Request, { params }: { params: Promise<{ name: string }> }) => {
  if (isPresenting()) return failure(403, "PRESENTING", "A backup holds every secret. Leave presentation mode first.");
  const name = (await params).name, stream = await readBackup(name); if (!stream) throw new NotFound("That backup");
  return new Response(stream, { headers: { "content-type": "application/zip", "cache-control": "no-store", "content-disposition": `attachment; filename="demiurge-${name}"` } });
});
