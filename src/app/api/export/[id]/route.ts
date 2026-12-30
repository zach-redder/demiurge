import { mentionsIn } from "@/lib/doc";
import { safeName, toMarkdown } from "@/lib/markdown";
import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { briefs, getEntry } from "@/server/world/entries";
import { id } from "@/server/world/schemas";
import { NotFound } from "@/server/world/universe";

/** One page as Markdown. */
export const GET = ownerRoute(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const db = getDb(), entry = await getEntry(db, id.parse((await params).id));
  if (!entry) throw new NotFound();
  const names = new Map((await briefs(db, mentionsIn(entry.body).keys())).map((x) => [x.id, x.title]));
  const text = `# ${entry.title}\n\n${entry.summary ? `*${entry.summary}*\n\n` : ""}${toMarkdown(entry.body, { titleOf: (x) => names.get(x) })}\n`;
  return new Response(text, { headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName(entry.title))}.md` } });
});
