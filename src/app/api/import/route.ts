import { z } from "zod";
import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { BadFile } from "@/server/world/assets";
import { commitImport, previewImport } from "@/server/world/import";
import { readSources } from "@/server/world/import-read";
import { id } from "@/server/world/schemas";
import { getUniverse } from "@/server/world/universe";

const choices = z.strictObject({ source: z.string().max(200), typeId: id, include: z.record(z.string(), id.nullable()), files: z.array(z.string()), stubs: z.boolean() });

/** The same files are sent twice: once to preview, and again, with `choices`, to import. */
export const POST = ownerRoute(async (request: Request) => {
  const form = await request.formData().catch(() => null), files = form?.getAll("file").filter((f): f is File => f instanceof File) ?? [];
  if (!form || !files.length) throw new BadFile("Choose some files first.");
  const paths = form.getAll("path").map(String), split = z.enum(["auto", "files", "sections"]).parse(form.get("split") ?? "auto"), chosen = form.get("choices");
  const read = await readSources(await Promise.all(files.map(async (f, i) => ({ path: paths[i] || f.name, data: new Uint8Array(await f.arrayBuffer()) }))), split);
  const db = getDb(), universeId = (await getUniverse(db)).id;
  return Response.json(typeof chosen === "string" ? await commitImport(db, universeId, read, choices.parse(JSON.parse(chosen))) : await previewImport(db, universeId, read));
});
