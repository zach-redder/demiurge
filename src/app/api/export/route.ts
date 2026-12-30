import { getDb, isPresenting } from "@/server/db";
import { failure, ownerRoute } from "@/server/guard";
import { exportFiles, zipStream } from "@/server/world/export";

/** Everything, as one zip. */
export const GET = ownerRoute(async () => isPresenting() ? failure(403, "PRESENTING", "An export made while presenting would miss your secrets and history. Leave presentation mode first.") : new Response(zipStream(await exportFiles(getDb())), {
  headers: { "content-type": "application/zip", "cache-control": "no-store", "content-disposition": `attachment; filename="demiurge-${new Date().toISOString().slice(0, 10)}.zip"` },
}));
