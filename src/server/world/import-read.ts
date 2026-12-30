import { unzipSync, strFromU8 } from "fflate";
import mammoth from "mammoth";
import { docOf, plainText, countWords, walk, type Doc } from "@/lib/doc";
import { fromHtml } from "@/lib/docx-html";
import { fromMarkdown, splitFrontMatter, type FrontMatter } from "@/lib/markdown";
import { recognize } from "./assets";

export type SourceFile = { path: string; data: Uint8Array };
export type Draft = { key: string; path: string; title: string; data: FrontMatter; body: Doc; words: number; whole: boolean };
export type Read = { drafts: Draft[]; files: SourceFile[]; problems: { path: string; reason: string }[] };

const MAX_UNPACKED = 1024 * 1024 * 1024, MAX_ENTRIES = 20_000, MAX_ONE = 100 * 1024 * 1024;
export const baseName = (path: string) => path.split(/[\\/]/).pop()!;
export const stem = (path: string) => baseName(path).replace(/\.[^.]+$/, "");
const ext = (path: string) => /\.([^.\\/]+)$/.exec(path)?.[1].toLowerCase() ?? "";
const hidden = (path: string) => path.split("/").some((p) => p.startsWith(".") || p === "__MACOSX");

function unpack(file: SourceFile, problems: Read["problems"]): SourceFile[] {
  let total = 0, count = 0;
  const out = unzipSync(file.data, {
    filter: (f) => {
      if (f.name.endsWith("/") || hidden(f.name)) return false;
      if (f.originalSize > MAX_ONE) { problems.push({ path: f.name, reason: "It is over 100 MB." }); return false; }
      total += f.originalSize;
      if (total > MAX_UNPACKED || ++count > MAX_ENTRIES) throw new Error("too big");
      return true;
    },
  });
  const files = Object.entries(out).map(([path, data]) => ({ path, data }));
  // One of our own exports: the tables, the readme and the pages about files aren't pages to import.
  const root = files.map((f) => /^(.*\/)?data\/entries\.json$/.exec(f.path)).find(Boolean);
  if (!root) return files;
  const at = root[1] ?? "";
  return files.filter((f) => f.path.startsWith(`${at}files/`) || (f.path.startsWith(`${at}markdown/`) && !f.path.startsWith(`${at}markdown/Assets/`)));
}

const headingText = (n: Doc) => plainText(docOf({ ...n, type: "paragraph" })).trim();

/** Cuts a long document at its main headings: the highest level that is used more than once. */
export function splitSections(doc: Doc, fallback: string): { title: string; body: Doc }[] {
  const nodes = doc.content ?? [], levels = nodes.filter((n) => n.type === "heading" && headingText(n)).map((n) => Number(n.attrs?.level ?? 1));
  const cut = [1, 2, 3, 4].find((l) => levels.filter((x) => x === l).length > 1);
  if (!cut) {
    const own = nodes[0]?.type === "heading" ? headingText(nodes[0]) : "";
    return [{ title: own || fallback, body: docOf(...(own ? nodes.slice(1) : nodes)) }];
  }
  const parts: { title: string; nodes: Doc[] }[] = [{ title: fallback, nodes: [] }];
  for (const n of nodes) {
    const level = n.type === "heading" ? Number(n.attrs?.level ?? 1) : 9;
    if (level <= cut && headingText(n)) {
      // A lone title above the sections names the opening part.
      if (level < cut && parts.length === 1 && !parts[0].nodes.length) parts[0].title = headingText(n);
      else parts.push({ title: headingText(n), nodes: [] });
    } else parts[parts.length - 1].nodes.push(n);
  }
  return parts.filter((p, i) => i > 0 || p.nodes.length).map((p) => ({ title: p.title, body: docOf(...p.nodes) }));
}

/** Reads whatever was dropped in, without touching the database. The same files always give the same keys. */
export async function readSources(input: SourceFile[], split: "auto" | "files" | "sections" = "auto"): Promise<Read> {
  const problems: Read["problems"] = [], drafts: Draft[] = [], files: SourceFile[] = [];
  const sources = input.flatMap((f) => {
    if (ext(f.path) !== "zip") return [f];
    try { return unpack(f, problems); } catch { problems.push({ path: f.path, reason: "This zip is damaged or too large to open." }); return []; }
  }).map((f) => ({ ...f, path: f.path.replace(/\\/g, "/") })).filter((f) => !hidden(f.path)).sort((a, b) => a.path.localeCompare(b.path, "en"));
  const texts = sources.filter((f) => ["md", "markdown", "txt"].includes(ext(f.path)));

  const add = (path: string, whole: Doc, data: FrontMatter, title: string, cut: boolean) => {
    const parts = cut ? splitSections(whole, title) : [{ title, body: whole }];
    parts.forEach((p, i) => drafts.push({ key: `${path}#${i}`, path, title: p.title.slice(0, 300), data: i ? { tags: data.tags ?? [] } : data, body: p.body, words: countWords(plainText(p.body)), whole: parts.length === 1 }));
  };
  for (const f of sources) {
    try {
      if (texts.includes(f)) {
        const { data, content } = splitFrontMatter(strFromU8(f.data)), body = ext(f.path) === "txt"
          ? docOf(...content.split(/\n\s*\n/).filter((p) => p.trim()).map((p) => ({ type: "paragraph", content: [{ type: "text", text: p.trim() }] }))) : fromMarkdown(content);
        const first = body.content?.[0], own = typeof data.title === "string" ? data.title : "";
        const cut = split === "sections" || (split === "auto" && texts.length === 1 && !Object.keys(data).length);
        // A page that opens with its own name as a heading doesn't need it twice.
        if (!cut && first?.type === "heading" && headingText(first).toLowerCase() === (own || stem(f.path)).toLowerCase()) body.content!.shift();
        add(f.path, body, data, own || stem(f.path), cut);
      } else if (ext(f.path) === "docx") {
        let n = 0;
        const html = await mammoth.convertToHtml({ buffer: Buffer.from(f.data) }, {
          styleMap: ["p[style-name='Title'] => h1:fresh"],
          convertImage: mammoth.images.imgElement(async (image) => {
            const name = `${stem(f.path)} picture ${++n}.${image.contentType.split("/")[1] ?? "png"}`;
            files.push({ path: `${f.path}/${name}`, data: new Uint8Array(await image.readAsBuffer()) });
            return { src: name };
          }),
        });
        add(f.path, fromHtml(html.value), {}, stem(f.path), split !== "files");
      } else if (recognize(f.data)) files.push(f);
      else problems.push({ path: f.path, reason: "This kind of file can’t be imported." });
    } catch { problems.push({ path: f.path, reason: "It couldn’t be read. It may be damaged." }); }
  }
  return { drafts, files, problems };
}

/** The page names a document points to. */
export function namesIn(doc: Doc) {
  const names: string[] = [];
  for (const n of walk(doc)) if ((n.type === "mention" || n.type === "embedRef") && n.attrs?.title) names.push(String(n.attrs.title));
  return names;
}
