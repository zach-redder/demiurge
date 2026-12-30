import { marked, type Token, type Tokens } from "marked";
import { docOf, mentionText, type Doc } from "./doc";

/** Names used in files on both ends of an export. */
export const safeName = (title: string) => title.replace(/[\\/:*?"<>|#^[\]\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "").slice(0, 120) || "Untitled";

type Out = { titleOf?: (id: string) => string | undefined; assetName?: (id: string) => string | undefined };
const escape = (s: string) => s.replace(/([\\`*_[\]<>])/g, "\\$1").replace(/^(\s*)(#{1,6}\s|[-+]\s|>)/, (_, a: string, b: string) => `${a}\\${b}`).replace(/^(\s*\d+)([.)]\s)/, "$1\\$2");
const wrap = { bold: "**", italic: "*", strike: "~~", code: "`" } as Record<string, string>;

function inlineOut(nodes: Doc[] = [], o: Out): string {
  return nodes.map((n) => {
    if (n.type === "hardBreak") return "  \n";
    if (n.type === "mention") {
      const title = safeName(o.titleOf?.(String(n.attrs?.id)) ?? String(n.attrs?.title ?? "")), label = n.attrs?.label ? String(n.attrs.label) : "";
      return label && label !== title ? `[[${title}|${label}]]` : `[[${title}]]`;
    }
    const raw = n.text ?? "", marks = n.marks ?? [], isCode = marks.some((m) => m.type === "code");
    // Markdown marks can't hug a space, so the space moves outside.
    const [, before, core, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw)!;
    if (!core) return raw;
    let text = isCode ? core : escape(core);
    for (const m of marks) if (wrap[m.type]) text = wrap[m.type] + text + wrap[m.type];
    const link = marks.find((m) => m.type === "link");
    if (link) text = `[${text}](${String(link.attrs?.href ?? "")})`;
    return before + text + after;
  }).join("");
}
const indent = (text: string, by: string) => text.split("\n").map((l, i) => (i && l ? by + l : l)).join("\n");

/** A script's lines keep their meaning in plain text: names in capitals, directions in brackets, verse as typed. */
function lineOut(n: Doc, o: Out): string {
  const text = inlineOut(n.content, o), kind = n.attrs?.kind;
  if (kind === "text") return inlineOut(n.content, o).replace(/^ +| {2,}/g, (s) => "\u00a0".repeat(s.length));
  if (!text.trim()) return "";
  if (kind === "heading" || kind === "page") return `## ${kind === "heading" ? text.toUpperCase() : text}`;
  if (kind === "section" || kind === "panel") return `### ${text}`;
  if (kind === "character" || kind === "transition") return `**${text.toUpperCase()}**`;
  if (kind === "parenthetical") return `*(${text.replace(/^\(|\)$/g, "")})*`;
  if (kind === "caption" || kind === "sound") return `*${kind === "sound" ? "SFX" : "Caption"}: ${text}*`;
  return text;
}
/** Lines that belong together have no gap between them: a name and what it says, a stanza, a two-column table. */
function joinBlocks(nodes: Doc[], o: Out) {
  return nodes.reduce((out, n, i) => {
    const before = nodes[i - 1], text = blockOut(n, o); if (!i) return n.type === "cue" ? `| See | Hear |\n| --- | --- |\n${text}` : text;
    if (n.type === "cue") return `${out}${before.type === "cue" ? "\n" : "\n\n| See | Hear |\n| --- | --- |\n"}${text}`;
    const a = before.attrs?.kind, b = n.attrs?.kind, tied = n.type === "line" && before.type === "line" && ((a === "text" && b === "text") || (a === "lyric" && b === "lyric") || ((a === "character" || a === "parenthetical") && (b === "dialogue" || b === "parenthetical")));
    return `${out}${tied ? (out.endsWith("\n") || !text ? "\n" : "  \n") : "\n\n"}${text}`;
  }, "");
}

function blockOut(n: Doc, o: Out): string {
  const kids = (sep = "\n\n") => (n.content ?? []).map((c) => blockOut(c, o)).join(sep);
  const items = (mark: (i: number) => string) => (n.content ?? []).map((item, i) => mark(i) + indent(blockOut(item, o), " ".repeat(mark(i).length))).join("\n");
  const asset = (id: unknown) => o.assetName?.(String(id)) ?? String(id);
  switch (n.type) {
    case "heading": return `${"#".repeat(Number(n.attrs?.level ?? 1))} ${inlineOut(n.content, o)}`;
    case "paragraph": return inlineOut(n.content, o);
    case "line": return lineOut(n, o);
    case "cue": return `| ${(n.content ?? []).map((c) => inlineOut(c.content, o).replace(/\s*\n/g, "<br>").replace(/\|/g, "\\|")).join(" | ")} |`;
    case "bulletList": return items(() => "- ");
    case "orderedList": return items((i) => `${Number(n.attrs?.start ?? 1) + i}. `);
    case "listItem": return (n.content ?? []).map((c, i) => (i ? (/List$/.test(c.type) ? "\n" : "\n\n") : "") + blockOut(c, o)).join("");
    case "taskList": return (n.content ?? []).map((c) => `- [${c.attrs?.checked ? "x" : " "}] ${indent((c.content ?? []).map((k) => blockOut(k, o)).join("\n"), "  ")}`).join("\n");
    case "blockquote": return kids().split("\n").map((l) => `> ${l}`.trimEnd()).join("\n");
    case "callout": return [`[!${String(n.attrs?.kind ?? "note")}]`, ...kids().split("\n")].map((l) => `> ${l}`.trimEnd()).join("\n");
    case "codeBlock": return `\`\`\`${String(n.attrs?.language ?? "")}\n${(n.content ?? []).map((c) => c.text ?? "").join("")}\n\`\`\``;
    case "horizontalRule": return "---";
    case "details": return `<details>\n<summary>${inlineOut(n.content?.[0]?.content, o)}</summary>\n\n${(n.content?.[1]?.content ?? []).map((c) => blockOut(c, o)).join("\n\n")}\n\n</details>`;
    case "table": {
      const rows = (n.content ?? []).map((r) => (r.content ?? []).map((c) => (c.content ?? []).map((b) => blockOut(b, o)).join(" ").replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|")));
      const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
      return rows.length ? [line(rows[0]), line(rows[0].map(() => "---")), ...rows.slice(1).map(line)].join("\n") : "";
    }
    case "image": case "audio": return `![${String(n.attrs?.caption ?? "").replace(/[[\]]/g, "")}](${encodeURI(asset(n.attrs?.assetId))})`;
    case "gallery": return (Array.isArray(n.attrs?.assetIds) ? n.attrs.assetIds : []).map((id) => `![](${encodeURI(asset(id))})`).join("\n");
    case "video": return String(n.attrs?.url ?? "");
    case "entryCard": return `![[${safeName(o.titleOf?.(String(n.attrs?.id)) ?? "Missing")}]]`;
    // Still waiting for their targets, as they are before an import finishes
    case "embedRef": return `![[${String(n.attrs?.title ?? "")}]]`;
    case "imageRef": return `![${String(n.attrs?.caption ?? "")}](${encodeURI(String(n.attrs?.src ?? ""))})`;
    case "videoRef": return String(n.attrs?.url ?? "");
    case "text": case "mention": return inlineOut([n], o);
    default: return kids();
  }
}
export const toMarkdown = (doc: Doc | null | undefined, o: Out = {}) => (doc?.content?.some((n) => n.type === "line" || n.type === "cue") ? joinBlocks(doc.content, o) : (doc?.content ?? []).map((n) => blockOut(n, o)).filter((s, i, all) => s || i < all.length - 1).join("\n\n")).trim();

// ---------------------------------------------------------------- reading

const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]!);
type Marks = NonNullable<Doc["marks"]>;
const WIKI = /(!?)\[\[([^[\]|#\n]*)(#[^[\]|\n]*)?(?:\|([^[\]\n]*))?\]\]/g;

/** `[[Name]]` becomes a mention that still needs its target; the importer fills in the id. */
function textIn(raw: string, marks: Marks): Doc[] {
  const out: Doc[] = [], push = (text: string) => { if (text) out.push({ type: "text", text, ...(marks.length ? { marks } : {}) }); };
  let at = 0;
  for (const m of raw.matchAll(WIKI)) {
    const name = m[2].trim();
    if (!name) continue;
    push(raw.slice(at, m.index));
    const title = name.replace(/\.md$/i, "").split("/").pop()!, label = m[4]?.trim();
    out.push({ type: "mention", attrs: { id: null, title, label: label && label !== title ? label : null, embed: Boolean(m[1]) } });
    at = m.index + m[0].length;
  }
  push(raw.slice(at));
  return out;
}
function inlineIn(tokens: Token[] = [], marks: Marks = []): Doc[] {
  return tokens.flatMap((t): Doc[] => {
    const inner = (more: Marks[number]) => inlineIn((t as Tokens.Strong).tokens, [...marks, more]);
    switch (t.type) {
      case "strong": return inner({ type: "bold" });
      case "em": return inner({ type: "italic" });
      case "del": return inner({ type: "strike" });
      case "codespan": return [{ type: "text", text: unescape(t.text), marks: [...marks, { type: "code" }] }];
      case "br": return [{ type: "hardBreak" }];
      case "link": return /^(https?:|mailto:)/i.test(t.href) ? inner({ type: "link", attrs: { href: t.href } }) : inlineIn(t.tokens, marks);
      case "image": return [{ type: "imageRef", attrs: { src: decode(t.href), caption: unescape(t.text ?? "") } }];
      case "escape": return textIn(unescape(t.text), marks);
      case "html": return [];
      default: return "tokens" in t && t.tokens?.length ? inlineIn(t.tokens, marks) : textIn(unescape(String((t as Tokens.Text).text ?? t.raw)), marks);
    }
  });
}
const decode = (s: string) => { try { return decodeURI(s); } catch { return s; } };

/** Pictures and embeds are blocks here, so a paragraph holding one is split around it. */
function paragraphs(nodes: Doc[]): Doc[] {
  const out: Doc[] = [];
  let run: Doc[] = [];
  const flush = () => { if (run.some((n) => n.type !== "text" || n.text?.trim())) out.push({ type: "paragraph", content: run }); run = []; };
  for (const n of nodes) {
    if (n.type === "imageRef") { flush(); out.push(n); }
    else if (n.type === "mention" && n.attrs?.embed) { flush(); out.push({ type: "embedRef", attrs: { title: n.attrs.title } }); }
    else run.push(n);
  }
  flush();
  return out;
}
/** Wiki links hold brackets that Markdown would read as links, so they are joined back into plain text first. */
const lexer = marked.use({
  extensions: [{
    name: "wiki", level: "inline", start: (s: string) => /!?\[\[/.exec(s)?.index,
    tokenizer(src: string) { const m = /^!?\[\[[^[\]\n]+\]\]/.exec(src); return m ? { type: "wiki", raw: m[0], text: m[0] } : undefined; },
  }],
});

function blocksIn(tokens: Token[]): Doc[] {
  const out: Doc[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    switch (t.type) {
      case "space": case "def": break;
      case "heading": out.push({ type: "heading", attrs: { level: Math.min(t.depth, 4) }, content: inlineIn(t.tokens).filter((n) => n.type !== "imageRef") }); break;
      case "paragraph": case "text": {
        const lone = /^https:\/\/\S+$/.exec(String(t.raw).trim());
        if (lone) { out.push({ type: "videoRef", attrs: { url: lone[0] } }); break; }
        out.push(...paragraphs("tokens" in t && t.tokens ? inlineIn(t.tokens) : textIn(unescape(t.text), [])));
        break;
      }
      case "list": {
        const list = t as Tokens.List, tasks = list.items.length > 0 && list.items.every((x) => x.task);
        const item = (x: Tokens.ListItem) => { const c = blocksIn(x.tokens.filter((k) => (k.type as string) !== "checkbox")); return c[0]?.type === "paragraph" ? c : [{ type: "paragraph" }, ...c]; };
        out.push(tasks ? { type: "taskList", content: list.items.map((x) => ({ type: "taskItem", attrs: { checked: Boolean(x.checked) }, content: item(x) })) }
          : { type: list.ordered ? "orderedList" : "bulletList", ...(list.ordered && list.start !== 1 ? { attrs: { start: Number(list.start) || 1 } } : {}), content: list.items.map((x) => ({ type: "listItem", content: item(x) })) });
        break;
      }
      case "blockquote": {
        const callout = /^\s*\[!(\w+)\][-+]?[ \t]*([^\n]*)\n?/.exec(t.text), content = blocksIn(callout ? lexer.lexer(t.text.slice(callout[0].length)) : t.tokens ?? []);
        const lead = callout?.[2].trim() ? [{ type: "paragraph", content: textIn(callout[2].trim(), [{ type: "bold" }]) }] : [];
        out.push(callout ? { type: "callout", attrs: { kind: calloutKind(callout[1]) }, content: [...lead, ...content].length ? [...lead, ...content] : [{ type: "paragraph" }] } : { type: "blockquote", content: content.length ? content : [{ type: "paragraph" }] });
        break;
      }
      case "code": out.push({ type: "codeBlock", attrs: { language: t.lang || null }, ...(t.text ? { content: [{ type: "text", text: t.text }] } : {}) }); break;
      case "hr": out.push({ type: "horizontalRule" }); break;
      case "table": {
        const row = (cells: Tokens.TableCell[], type: string) => ({ type: "tableRow", content: cells.map((c) => ({ type, content: [{ type: "paragraph", content: inlineIn(c.tokens).filter((n) => n.type !== "imageRef") }] })) });
        out.push({ type: "table", content: [row(t.header, "tableHeader"), ...t.rows.map((r: Tokens.TableCell[]) => row(r, "tableCell"))] });
        break;
      }
      case "html": {
        const open = /^<details>\s*<summary>([\s\S]*?)<\/summary>/.exec(t.text);
        if (open) {
          let depth = 1, j = i + 1;
          for (; j < tokens.length; j++) { const h = tokens[j]; if (h.type === "html") { if (h.text.startsWith("<details>")) depth++; if (h.text.startsWith("</details>") && --depth === 0) break; } }
          const content = blocksIn(tokens.slice(i + 1, j));
          out.push({ type: "details", content: [{ type: "detailsSummary", content: inlineIn(lexer.Lexer.lexInline(open[1])) }, { type: "detailsContent", content: content.length ? content : [{ type: "paragraph" }] }] });
          i = j;
        } else { const text = unescape(t.text.replace(/<[^>]*>/g, "")).trim(); if (text) out.push({ type: "paragraph", content: textIn(text, []) }); }
        break;
      }
      default: { const text = String(t.raw ?? "").trim(); if (text) out.push({ type: "paragraph", content: textIn(text, []) }); }
    }
  }
  return out.map((n) => (n.content && !n.content.length ? { ...n, content: undefined } : n));
}
export const calloutKinds = { note: "Note", idea: "Idea", question: "Question", warning: "Warning" } as const;
const calloutKind = (k: string) => (k.toLowerCase() in calloutKinds ? k.toLowerCase() : /tip|hint|example/i.test(k) ? "idea" : /help|faq/i.test(k) ? "question" : /warn|danger|bug|fail|caution/i.test(k) ? "warning" : "note");

/** Markdown to a document. References to other pages, pictures and videos come out unresolved (`mention` without an id, `embedRef`, `imageRef`, `videoRef`). */
export const fromMarkdown = (markdown: string): Doc => docOf(...blocksIn(lexer.lexer(markdown.replace(/\r\n?/g, "\n"))));

export type FrontMatter = Record<string, string | string[]>;
/** The small part of YAML that notes really use: `key: value`, `[a, b]` and dashed lists. */
export function splitFrontMatter(source: string): { data: FrontMatter; content: string } {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), m = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(text);
  if (!m) return { data: {}, content: text };
  const data: FrontMatter = {}, clean = (v: string) => { const s = v.trim(); if (/^".*"$/.test(s)) try { return String(JSON.parse(s)); } catch { /* not JSON after all */ } return s.replace(/^(['"])([\s\S]*)\1$/, "$2"); };
  let key = "";
  for (const line of m[1].split("\n")) {
    const item = /^\s*-\s+(.*)$/.exec(line), pair = /^([^\s:#-][^:]*):\s*(.*)$/.exec(line);
    if (item && key) data[key] = [...(Array.isArray(data[key]) ? data[key] : []), clean(item[1])];
    else if (pair) {
      key = pair[1].trim().toLowerCase();
      const v = pair[2].trim();
      if (/^\[.*\]$/.test(v)) { let list: string[]; try { list = (JSON.parse(v) as unknown[]).map(String); } catch { list = v.slice(1, -1).split(",").map(clean).filter(Boolean); } data[key] = list; }
      else if (v) data[key] = clean(v);
    }
  }
  return { data, content: text.slice(m[0].length) };
}
export const mentionLabel = mentionText;
