import { z } from "zod";
import { safeName } from "@/lib/markdown";
import { toPaper, toText } from "@/lib/material";
import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { gather, picturesOf } from "@/server/print/gather";
import { pdfPress, toPdf } from "@/server/print/pdf";
import { readPictures } from "@/server/print/pictures";
import { toWord } from "@/server/print/word";
import { id } from "@/server/world/schemas";
import { getUniverse } from "@/server/world/universe";

const query = z.object({ format: z.enum(["pdf", "docx", "md"]).default("pdf"), what: z.enum(["page", "work", "brief"]).default("page"), size: z.enum(["letter", "a4"]).default("letter"), part: id.optional(), secrets: z.enum(["0", "1"]).default("0") });
const kinds = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", md: "text/markdown; charset=utf-8" };

/** A page, a piece or its brief, as a file to keep or send. */
export const GET = ownerRoute(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const db = getDb(), q = query.parse(Object.fromEntries(new URL(request.url).searchParams)), entry = id.parse((await params).id), material = await gather(db, (await getUniverse(db)).id, entry, { what: q.what, part: q.part ?? null, secrets: q.secrets === "1" });
  const file = async (): Promise<string | Buffer> => {
    if (q.format === "md") return toText(material);
    const pics = await readPictures(await picturesOf(db, material));
    if (q.format === "docx") return toWord(toPaper(material, { size: q.size, pics }), pics);
    const press = pdfPress(); return toPdf(toPaper(material, { size: q.size, pics, measure: press.measure }), pics, press);
  };
  const body = await file();
  return new Response(typeof body === "string" ? body : new Uint8Array(body), { headers: { "content-type": kinds[q.format], "cache-control": "no-store", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName(q.what === "brief" ? `${material.title} brief` : material.title))}.${q.format}` } });
});
