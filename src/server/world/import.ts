import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { canons, isLinkKind, type Canon } from "@/lib/world";
import type { Doc } from "@/lib/doc";
import type { Database } from "@/server/db";
import { assets, entries, importBatches } from "@/server/db/schema";
import { deleteFile } from "@/server/storage";
import { videoEmbed } from "@/lib/video";
import { createAsset, createVideo } from "./assets";
import { addLink, createEntry, saveEntry, setLinkField, setTags, trashEntries } from "./entries";
import { baseName, namesIn, stem, type Draft, type Read } from "./import-read";
import { getRelations, getTypes, type EntryType, type Tx } from "./universe";

const same = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const list = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : v.split(",")).map((s) => s.trim().replace(/^#/, "")).filter(Boolean);
const wiki = (v: string | string[]) => (Array.isArray(v) ? v : [v]).flatMap((s) => { const found = [...s.matchAll(/\[\[([^[\]|#]+)/g)].map((m) => m[1].trim()); return found.length ? found : [s.trim()]; }).filter(Boolean);
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif|mp3|wav|ogg|flac|m4a)$/i;

/** The type a page asks for itself, or the one its folder is named after. */
export function guessType(draft: Pick<Draft, "path" | "data">, types: EntryType[]) {
  const find = (name: string) => types.find((t) => t.key !== "asset" && [t.key, t.name, t.plural].some((n) => same(n) === same(name)));
  const asked = typeof draft.data.type === "string" ? find(draft.data.type) : undefined;
  return asked ?? draft.path.split("/").slice(0, -1).reverse().map(find).find(Boolean);
}
async function knownNames(db: Tx, universeId: string) {
  const rows = await db.select({ id: entries.id, title: entries.title, aliases: entries.aliases }).from(entries).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt)));
  const names = new Map<string, { id: string; title: string }>();
  for (const r of rows) for (const n of r.aliases) names.set(same(n), r);
  for (const r of rows) names.set(same(r.title), r); // A title beats someone else's alias
  return names;
}
/** Every name a page points to: in its text, in its link fields and in its list of links. */
const pointsTo = (d: Draft, type: EntryType | undefined) => [
  ...namesIn(d.body).filter((n) => !IMAGE_NAME.test(n)),
  ...(type?.fields ?? []).filter((f) => isLinkKind(f.kind)).flatMap((f) => { const v = d.data[f.label.toLowerCase()]; return v ? wiki(v) : []; }),
  ...list(d.data.links).flatMap((l) => [...l.matchAll(/\[\[([^[\]|#]+)/g)].map((m) => m[1].trim())),
];

/** A `[[link]]` in a folder of notes goes by the file's name. Sections cut from one document have no file of their own. */
const fileName = (d: Draft) => (d.whole ? [stem(d.path)] : []);

export type PreviewItem = { key: string; path: string; title: string; words: number; typeId: string | null; tags: string[]; duplicate: { id: string | null; title: string } | null };
export type Preview = { items: PreviewItem[]; files: { path: string; name: string; duplicate: boolean }[]; missing: string[]; problems: Read["problems"] };

/** What an import would do. Changes nothing. */
export async function previewImport(db: Tx, universeId: string, read: Read): Promise<Preview> {
  const [types, known, held] = await Promise.all([
    getTypes(db, universeId), knownNames(db, universeId),
    db.select({ name: assets.filename, size: assets.size }).from(assets).innerJoin(entries, eq(entries.id, assets.entryId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt))),
  ]);
  const seen = new Map<string, string>(), have = new Set(held.map((f) => `${f.name}/${f.size}`));
  const items = read.drafts.map((d) => {
    const exists = known.get(same(d.title)), twin = seen.get(same(d.title));
    seen.set(same(d.title), d.title);
    return { key: d.key, path: d.path, title: d.title, words: d.words, typeId: guessType(d, types)?.id ?? null, tags: list(d.data.tags), duplicate: exists ? { id: exists.id, title: exists.title } : twin ? { id: null, title: twin } : null };
  });
  const coming = new Set(read.drafts.flatMap((d) => [d.title, ...list(d.data.aliases), ...fileName(d)]).map(same)), missing = new Map<string, string>();
  for (const d of read.drafts) for (const n of pointsTo(d, guessType(d, types))) if (!known.has(same(n)) && !coming.has(same(n)) && !missing.has(same(n))) missing.set(same(n), n);
  return { items, missing: [...missing.values()], problems: read.problems, files: read.files.map((f) => ({ path: f.path, name: baseName(f.path), duplicate: have.has(`${baseName(f.path)}/${f.data.byteLength}`) })) };
}

export type Choices = { source: string; typeId: string; include: Record<string, string | null>; files: string[]; stubs: boolean };

/** `include` maps each chosen page's key to its type (null for the one the preview guessed, or the default). All of it happens, or none of it. */
export async function commitImport(db: Database, universeId: string, read: Read, choices: Choices) {
  const stored: string[] = [];
  try {
    return await db.transaction(async (tx) => {
      const [batch] = await tx.insert(importBatches).values({ universeId, source: choices.source.slice(0, 200) }).returning();
      const types = await getTypes(tx, universeId), relations = await getRelations(tx, universeId), names = await knownNames(tx, universeId);
      const fallback = types.find((t) => t.id === choices.typeId);
      if (!fallback) throw new Error("Choose what the pages should become.");
      let count = 0;

      const pictures = new Map<string, typeof assets.$inferSelect>();
      for (const row of await tx.select({ a: assets }).from(assets).innerJoin(entries, eq(entries.id, assets.entryId)).where(and(eq(entries.universeId, universeId), isNull(entries.deletedAt), sql`${assets.path} is not null`))) pictures.set(same(row.a.filename), row.a);
      const wantedFiles = new Set(choices.files);
      for (const f of read.files.filter((x) => wantedFiles.has(x.path))) {
        const asset = await createAsset(tx, universeId, { name: baseName(f.path), data: f.data }, { importBatchId: batch.id, onStored: (path) => stored.push(path) });
        pictures.set(same(asset.filename), asset);
        count++;
      }

      // First every page, so that links between them have somewhere to land; then their text.
      const chosen = read.drafts.filter((d) => d.key in choices.include).map((d) => ({ d, type: types.find((t) => t.id === choices.include[d.key]) ?? guessType(d, types) ?? fallback }));
      const made: { d: Draft; type: EntryType; id: string; version: number }[] = [], fresh = new Set<string>(), byFile = new Set<string>();
      for (const { d, type } of chosen) {
        const canon = canons.find((c) => c.toLowerCase() === String(d.data.canon ?? "").toLowerCase()) as Canon | undefined, aliases = list(d.data.aliases);
        const entry = await createEntry(tx, { universeId, typeId: type.id, title: d.title, aliases, canon, summary: typeof d.data.summary === "string" ? d.data.summary : "", importBatchId: batch.id, reason: "import", useTemplate: false });
        made.push({ d, type, id: entry.id, version: entry.version });
        count++;
      }
      const name = (n: string, m: (typeof made)[number]) => { if (!fresh.has(same(n))) { names.set(same(n), { id: m.id, title: m.d.title }); fresh.add(same(n)); } };
      for (const m of made) for (const n of fileName(m.d)) { name(n, m); byFile.add(same(n)); }
      for (const m of made) name(m.d.title, m);
      for (const m of made) for (const n of list(m.d.data.aliases)) name(n, m);
      if (choices.stubs) for (const { d, type } of made) for (const n of pointsTo(d, type)) if (!names.has(same(n))) {
        names.set(same(n), await createEntry(tx, { universeId, typeId: fallback.id, title: n, canon: "Brainstorm", importBatchId: batch.id, reason: "import", useTemplate: false }));
        count++;
      }

      const settle = async (n: Doc): Promise<Doc> => {
        const title = String(n.attrs?.title ?? ""), target = names.get(same(title));
        const words = (text: string, marks?: Doc["marks"]): Doc => ({ type: "text", text, ...(marks ? { marks } : {}) }), say = (text: string, marks?: Doc["marks"]): Doc => ({ type: "paragraph", content: [words(text, marks)] });
        const file = (name: string, caption = "") => { const a = pictures.get(same(baseName(name))); return a ? { type: a.kind, attrs: { assetId: a.id, caption } } : null; };
        switch (n.type) {
          case "mention": return target ? { type: "mention", attrs: { id: target.id, title: target.title, label: n.attrs?.label ?? (same(title) === same(target.title) || byFile.has(same(title)) ? null : title) } } : words(String(n.attrs?.label || title));
          case "embedRef": return file(title) ?? (target ? { type: "entryCard", attrs: { id: target.id } } : say(title));
          case "imageRef": {
            const src = String(n.attrs?.src ?? ""), caption = String(n.attrs?.caption ?? "");
            return file(src, caption) ?? (/^https?:/i.test(src) ? say(caption || src, [{ type: "link", attrs: { href: src } }]) : say(`[Missing file: ${baseName(src)}]`));
          }
          case "videoRef": {
            const url = String(n.attrs?.url);
            if (!videoEmbed(url)) return say(url, [{ type: "link", attrs: { href: url } }]);
            return { type: "video", attrs: { assetId: (await createVideo(tx, universeId, url, undefined, batch.id)).id, url } };
          }
          case "heading": return { ...n, attrs: { ...n.attrs, level: Math.min(4, Math.max(2, Number(n.attrs?.level ?? 2))) } }; // The page's title is its only top heading
          default: { if (!n.content) return n; const content: Doc[] = []; for (const c of n.content) content.push(await settle(c)); return { ...n, content }; }
        }
      };

      for (const m of made) {
        const { data } = m.d, used = new Set(["title", "type", "aliases", "tags", "canon", "summary", "image", "links", "notes"]), fields: Record<string, unknown> = {};
        for (const f of m.type.fields) {
          const key = f.label.toLowerCase(), v = data[key];
          if (v === undefined || used.has(key)) continue;
          used.add(key);
          if (isLinkKind(f.kind)) {
            const ids = wiki(v).flatMap((n) => names.get(same(n))?.id ?? []);
            const saved = await setLinkField(tx, m.id, m.version, f.id, ids);
            m.version = saved.version;
          } else {
            const text = Array.isArray(v) ? v.join(", ") : v;
            if (f.kind === "number" && !Number.isFinite(Number(text))) used.delete(key);
            else if (f.kind === "image") { const a = pictures.get(same(baseName(text))); if (a) fields[f.id] = a.id; else used.delete(key); }
            else fields[f.id] = f.kind === "number" ? Number(text) : f.kind === "boolean" ? /^(true|yes|1)$/i.test(text) : text;
          }
        }
        // Whatever has no field to go in is kept in the notes rather than dropped.
        const spare = Object.entries(data).filter(([k, v]) => !used.has(k) && v.length).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`);
        const image = typeof data.image === "string" ? pictures.get(same(baseName(data.image))) : undefined;
        await saveEntry(tx, m.id, m.version, { body: await settle(m.d.body), fields, imageId: image?.id, authorNotes: [typeof data.notes === "string" ? data.notes : "", ...spare].filter(Boolean).join("\n") }, "import");
        await setTags(tx, universeId, m.id, list(data.tags));
        for (const l of Array.isArray(data.links) ? data.links : []) {
          const p = /^(.*?):\s*\[\[([^[\]|#]+)\]\]\s*(?:\((.*)\))?$/.exec(l), relation = p && relations.find((r) => same(r.name) === same(p[1])), target = p && names.get(same(p[2]));
          if (relation && target && target.id !== m.id) await addLink(tx, { universeId, sourceId: m.id, targetId: target.id, relationTypeId: relation.id, note: p[3] ?? "" });
        }
      }
      await tx.update(importBatches).set({ entryCount: count }).where(eq(importBatches.id, batch.id));
      return { batchId: batch.id, count, first: made.length === 1 ? made[0].id : null };
    });
  } catch (error) {
    // Files can't be rolled back with the rows, so they're cleared away here.
    await Promise.allSettled(stored.map(deleteFile));
    throw error;
  }
}

/** Moves everything an import made to the trash, where it can still be recovered. */
export async function undoImport(db: Database, universeId: string, batchId: string) {
  return db.transaction(async (tx) => {
    const [batch] = await tx.update(importBatches).set({ deletedAt: new Date() }).where(and(eq(importBatches.id, batchId), eq(importBatches.universeId, universeId), isNull(importBatches.deletedAt))).returning();
    if (!batch) return 0;
    const rows = await tx.select({ id: entries.id }).from(entries).where(and(eq(entries.importBatchId, batchId), isNull(entries.deletedAt)));
    if (rows.length) await trashEntries(tx, rows.map((r) => r.id));
    return rows.length;
  });
}
export const listImports = (db: Tx, universeId: string) => db.select().from(importBatches).where(and(eq(importBatches.universeId, universeId), isNull(importBatches.deletedAt))).orderBy(desc(importBatches.createdAt)).limit(50);
