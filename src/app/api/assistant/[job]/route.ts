import { z } from "zod";
import type { AnswerEvent } from "@/lib/assistant";
import { answer, ideasFor, namesLike, pagesIn, pictureOf, summaryOf } from "@/server/ai/ask";
import { AssistantStop, explain, getSettings, saveSettings, settingsShape, statusOf, usesByJob } from "@/server/ai/claude";
import { estimate, notesOf, proofread, readClosely, remember, settleNote } from "@/server/ai/editor";
import { namedPages, textParts, type World } from "@/server/ai/world";
import { getDb } from "@/server/db";
import { ownerRoute } from "@/server/guard";
import { safeError } from "@/server/safe-error";
import { namesOf } from "@/server/world/names";
import { id } from "@/server/world/schemas";
import { getUniverse, NotFound } from "@/server/world/universe";

type Ask = { params: Promise<{ job: string }> };
const about = z.strictObject({ id }), turn = z.strictObject({ question: z.string().max(4000), answer: z.string().max(40_000) });
async function world(): Promise<World> { const db = getDb(); return { db, universeId: (await getUniverse(db)).id }; }

/** Sends an answer line by line as it's written. Closing the window stops it, and stops paying for it. */
function streamed(request: Request, run: (signal: AbortSignal, tell: (e: AnswerEvent) => void) => Promise<void>) {
  const stop = new AbortController(), encoder = new TextEncoder(); request.signal.addEventListener("abort", () => stop.abort());
  return new Response(new ReadableStream({
    async start(out) {
      const tell = (e: AnswerEvent) => { if (!stop.signal.aborted) out.enqueue(encoder.encode(`${JSON.stringify(e)}\n`)); };
      try { await run(stop.signal, tell); } catch (error) {
        const known = explain(error); if (!(known instanceof AssistantStop || known instanceof NotFound)) console.error(safeError(known));
        tell({ type: "error", code: known instanceof AssistantStop ? known.code : "FAILED", message: known instanceof AssistantStop || known instanceof NotFound ? known.message : "Something went wrong on the server. Try again." });
      }
      try { out.close(); } catch { /* Already closed by the reader */ }
    },
    cancel() { stop.abort(); },
  }), { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
}

export const GET = ownerRoute(async (request: Request, { params }: Ask) => {
  const { job } = await params, w = await world(), q = new URL(request.url).searchParams;
  switch (job) {
    case "status": return Response.json({ ...(await statusOf(w.db)), uses: await usesByJob(w.db) });
    case "notes": {
      const one = id.parse(q.get("id")), parts = q.has("all") ? await textParts(w, one) : [];
      return Response.json({ notes: await notesOf(w, [one, ...parts.map((p) => p.id)]), titles: Object.fromEntries(parts.map((p) => [p.id, p.title])) });
    }
    case "estimate": return Response.json(await estimate(w, id.parse(q.get("id")), q.has("all")));
    case "named": return Response.json(await namedPages(w));
    default: throw new NotFound("That");
  }
});

export const POST = ownerRoute(async (request: Request, { params }: Ask) => {
  const { job } = await params, w = await world(), body: unknown = await request.json(), signal = request.signal;
  switch (job) {
    case "settings": { await saveSettings(w.db, { ...(await getSettings(w.db)), ...settingsShape.partial().parse(body) }); return Response.json(await statusOf(w.db)); }
    case "settle": { const p = z.strictObject({ id, status: z.enum(["open", "applied", "dismissed"]) }).parse(body); await settleNote(w, p.id, p.status); return Response.json({ ok: true }); }
    case "proofread": return Response.json(await proofread(w, about.parse(body).id, signal));
    case "remember": return Response.json(await remember(w, about.parse(body).id, signal));
    case "check": { const p = z.strictObject({ id, passage: z.string().trim().min(1).max(60_000).optional() }).parse(body); return Response.json(await readClosely(w, p.id, p.passage, signal)); }
    case "ask": { const p = z.strictObject({ question: z.string().trim().min(1).max(4000), history: z.array(turn).max(20).optional(), pageId: id.optional() }).parse(body); return streamed(request, (s, tell) => answer(w, { ...p, signal: s }, tell)); }
    case "summary": { const p = about.parse(body); return streamed(request, (s, tell) => summaryOf(w, p.id, s, tell)); }
    case "ideas": { const p = z.strictObject({ id, about: z.string().max(2000).default("") }).parse(body); return Response.json(await ideasFor(w, p.id, p.about.trim(), signal)); }
    case "pages": return Response.json(await pagesIn(w, about.parse(body).id, signal));
    case "picture": return Response.json(await pictureOf(w, about.parse(body).id, signal));
    case "names": {
      const p = z.strictObject({ typeIds: z.array(id).max(200), languageId: id.nullish(), like: z.array(z.string().max(300)).max(200).default([]), about: z.string().max(2000).default(""), kind: z.string().max(200) }).parse(body), known = await namesOf(w.db, w.universeId, p);
      return Response.json(await namesLike(w, { ...p, like: [...p.like, ...known.like], words: known.words, taken: known.taken }, signal));
    }
    default: throw new NotFound("That");
  }
}, (path) => /\/(ask|summary)$/.test(path));
