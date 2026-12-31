import type { Board } from "@/lib/board";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { strToU8, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import type { Database } from "@/server/db";
import * as schema from "@/server/db/schema";
import { safeName, toMarkdown } from "@/lib/markdown";
import { isLinkKind } from "@/lib/world";
import { readFileStream } from "@/server/storage";

/** Every table with something of the owner's in it. Sign-in tables hold only sessions and keys, which must not leave the server. */
/** A board as words: what's on it, then the lines, which are ideas and not connections. */
function boardText(b: Board, page: (id: string) => string, file: (id: string) => string) {
  const names = new Map(b.cards.map((c) => [c.id, c.t === "page" ? page(c.entryId) : c.t === "picture" ? `![](../../files/${file(c.file)})` : c.text.trim().replace(/\s*\n\s*/g, " / ") || "(empty note)"]));
  return [b.cards.length && `## On the board\n\n${b.cards.map((c) => `- ${names.get(c.id)}`).join("\n")}`, b.lines.length && `## Ideas for connections\n\n${b.lines.map((l) => `- ${names.get(l.from)} — ${l.label || "?"} — ${names.get(l.to)}`).join("\n")}`].filter(Boolean).join("\n\n");
}

export const exportedTables = {
  universes: schema.universes, entryTypes: schema.entryTypes, typeFields: schema.typeFields, relationTypes: schema.relationTypes, entries: schema.entries, links: schema.links,
  tags: schema.tags, entryTags: schema.entryTags, revisions: schema.revisions, assets: schema.assets, assetUses: schema.assetUses, flags: schema.flags,
  savedViews: schema.savedViews, importBatches: schema.importBatches, tasks: schema.tasks, commissions: schema.commissions, appSettings: schema.appSettings,
  mapObjects: schema.mapObjects, mapStyles: schema.mapStyles, mapLayers: schema.mapLayers, mapViews: schema.mapViews, writingDays: schema.writingDays, editorNotes: schema.editorNotes, entryReads: schema.entryReads, assistantUses: schema.assistantUses,
};
export const privateTables = ["users", "sessions", "accounts", "verifications", "rate_limits"];

const README = `This is a full export of Demiurge. You can read it without the site.

markdown/  One file per page, sorted by type. Links are written as [[Page name]]. Facts are at the top of each file.
files/     Every picture and sound you uploaded.
data/      Every table as JSON, including history, links and the trash.
`;
const yaml = (v: string | string[]) => JSON.stringify(v);
const MAX_ZIP = 4 * 1024 ** 3 - 64 * 1024 ** 2;

/** Where each file was stored, so a backup can put it back. */
export const FILE_LIST = "data/stored_files.json";
export type ExportFile = { name: string; text: string } | { name: string; stored: string; size: number };

/** Lists everything the export holds, all read from one moment in time. */
export async function exportFiles(db: Database): Promise<ExportFile[]> {
  const t = await db.transaction(async (tx) => {
    const read = async <T extends PgTable>(table: T): Promise<T["$inferSelect"][]> => {
      const columns = Object.fromEntries(Object.entries(getTableColumns(table)).filter(([name]) => name !== "search"));
      return (await tx.select(columns).from(table as PgTable)) as T["$inferSelect"][];
    };
    const e = exportedTables;
    return {
      universes: await read(e.universes), entryTypes: await read(e.entryTypes), typeFields: await read(e.typeFields), relationTypes: await read(e.relationTypes), entries: await read(e.entries), links: await read(e.links),
      tags: await read(e.tags), entryTags: await read(e.entryTags), revisions: await read(e.revisions), assets: await read(e.assets), assetUses: await read(e.assetUses), flags: await read(e.flags),
      savedViews: await read(e.savedViews), importBatches: await read(e.importBatches), tasks: await read(e.tasks), commissions: await read(e.commissions), appSettings: await read(e.appSettings),
      mapObjects: await read(e.mapObjects), mapStyles: await read(e.mapStyles), mapLayers: await read(e.mapLayers), mapViews: await read(e.mapViews), writingDays: await read(e.writingDays), editorNotes: await read(e.editorNotes), entryReads: await read(e.entryReads), assistantUses: await read(e.assistantUses),
    } satisfies { [K in keyof typeof e]: unknown };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });

  const out: ExportFile[] = [{ name: "README.txt", text: README }];
  for (const [key, rows] of Object.entries(t)) out.push({ name: `data/${getTableName(exportedTables[key as keyof typeof t])}.json`, text: JSON.stringify(rows, null, 1) });

  // Names must be unique whatever the case, because Windows and macOS treat "Vale" and "vale" as one file.
  const unique = (taken: Set<string>, name: string, end = "") => { let n = name; for (let i = 2; taken.has((n + end).toLowerCase()); i++) n = `${name} (${i})`; taken.add((n + end).toLowerCase()); return n + end; };
  const pageNames = new Map<string, string>(), takenPages = new Set<string>(), live = t.entries.filter((e) => !e.deletedAt).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const e of live) pageNames.set(e.id, unique(takenPages, safeName(e.title)));
  const fileNames = new Map<string, string>(), takenFiles = new Set<string>();
  for (const a of t.assets) if (a.path) {
    const dot = a.path.lastIndexOf("."), end = a.path.slice(dot), name = safeName(a.filename.replace(/\.[^.]+$/, "") || "file");
    fileNames.set(a.id, unique(takenFiles, name, end));
    out.push({ name: `files/${fileNames.get(a.id)}`, stored: a.path, size: a.size });
  }
  out.push({ name: FILE_LIST, text: JSON.stringify(t.assets.flatMap((a) => (a.path ? [{ name: `files/${fileNames.get(a.id)}`, path: a.path, mime: a.mime }] : []))) });

  const types = new Map(t.entryTypes.map((x) => [x.id, x])), relations = new Map(t.relationTypes.map((r) => [r.id, r])), tagNames = new Map(t.tags.map((x) => [x.id, x.name]));
  const bySource = Map.groupBy(t.links.filter((l) => !l.deletedAt && pageNames.has(l.targetId)).sort((a, b) => a.position - b.position), (l) => l.sourceId), tagsBy = Map.groupBy(t.entryTags, (x) => x.entryId), assetBy = new Map(t.assets.map((a) => [a.entryId, a]));
  const inside = Map.groupBy(t.links.filter((l) => l.origin === "part" && !l.deletedAt && pageNames.has(l.sourceId)).sort((a, b) => a.position - b.position), (l) => l.targetId);
  const wiki = (id: string) => `[[${pageNames.get(id)}]]`;
  for (const e of live) {
    const type = types.get(e.typeId), name = pageNames.get(e.id)!, own = bySource.get(e.id) ?? [], asset = assetBy.get(e.id), lines: string[] = [];
    const put = (key: string, v: string | string[] | null | undefined) => { if (v?.length) lines.push(`${key}: ${yaml(v)}`); };
    put("title", e.title); put("type", type?.name); put("canon", e.canon); put("aliases", e.aliases); put("tags", (tagsBy.get(e.id) ?? []).map((x) => tagNames.get(x.tagId)!).filter(Boolean)); put("summary", e.summary);
    if (e.imageId && fileNames.has(e.imageId)) put("image", `../../files/${fileNames.get(e.imageId)}`);
    if (e.cover && fileNames.has(e.cover.id)) put("cover", `../../files/${fileNames.get(e.cover.id)}`);
    for (const f of t.typeFields.filter((x) => x.typeId === e.typeId && !x.deletedAt).sort((a, b) => a.position - b.position)) {
      if (isLinkKind(f.kind)) put(f.label, own.filter((l) => l.fieldId === f.id).map((l) => wiki(l.targetId)));
      else { const v = e.fields[f.id]; if (v !== undefined && v !== null) put(f.label, f.kind === "image" ? fileNames.get(String(v)) : String(v)); }
    }
    put("links", own.filter((l) => l.origin === "manual").map((l) => `${relations.get(l.relationTypeId)?.name ?? "related to"}: ${wiki(l.targetId)}${l.note ? ` (${l.note})` : ""}`));
    const home = own.find((l) => l.origin === "part"); put("part of", home && wiki(home.targetId)); put("contains", inside.get(e.id)?.map((l) => wiki(l.sourceId)));
    for (const [slot, picks] of Map.groupBy(own.filter((l) => l.origin === "pick"), (l) => l.slot ?? "gallery")) put(`gathers ${slot}`, picks.map((l) => `${wiki(l.targetId)}${l.note ? ` (${l.note})` : ""}`));
    if (asset) { put("file", fileNames.has(asset.id) ? `../../files/${fileNames.get(asset.id)}` : asset.url); put("credit", asset.credit); put("tool", asset.tool); put("prompt", asset.prompt); put("license", asset.license); if (asset.creatorId && pageNames.has(asset.creatorId)) put("creator", wiki(asset.creatorId)); }
    put("notes", e.authorNotes);
    const body = toMarkdown(e.body, { titleOf: (id) => pageNames.get(id), assetName: (id) => (fileNames.has(id) ? `../../files/${fileNames.get(id)}` : "missing-file") });
    out.push({ name: `markdown/${safeName(type?.plural ?? "Other")}/${name}.md`, text: `---\n${lines.join("\n")}\n---\n\n${[body, e.board && boardText(e.board, (id) => (pageNames.has(id) ? wiki(id) : "a page that’s gone"), (id) => fileNames.get(id) ?? "missing-file")].filter(Boolean).join("\n\n")}\n` });
  }
  return out;
}

/** Packs the files one at a time, so a large library never sits in memory at once. */
export function zipStream(files: ExportFile[]): ReadableStream<Uint8Array> {
  if (files.reduce((n, f) => n + ("stored" in f ? f.size : f.text.length), 0) > MAX_ZIP) throw new Error("This export is over 4 GB, which is more than one zip can hold.");
  async function* pack() {
    let ready: Uint8Array[] = [], failure: Error | null = null;
    const zip = new Zip((error, chunk) => { if (error) failure = error; else ready.push(chunk); });
    const drain = function* () { if (failure) throw failure; const now = ready; ready = []; yield* now; };
    const missing: string[] = [];
    for (const f of files) {
      if ("text" in f) { const part = new ZipDeflate(f.name, { level: 6 }); zip.add(part); part.push(strToU8(f.text), true); yield* drain(); continue; }
      const stream = await readFileStream(f.stored);
      if (!stream) { missing.push(f.name); continue; }
      const part = new ZipPassThrough(f.name); // Pictures and sound are already compressed
      zip.add(part);
      for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) { part.push(new Uint8Array(chunk)); yield* drain(); }
      part.push(new Uint8Array(0), true);
      yield* drain();
    }
    if (missing.length) { const part = new ZipDeflate("MISSING FILES.txt"); zip.add(part); part.push(strToU8(`These files are listed in the library but could not be found in storage:\n\n${missing.join("\n")}\n`), true); }
    zip.end();
    yield* drain();
  }
  const chunks = pack();
  return new ReadableStream({
    async pull(c) { try { const { done, value } = await chunks.next(); if (done) c.close(); else c.enqueue(value); } catch (e) { c.error(e); } },
    async cancel() { await chunks.return(undefined); },
  });
}
