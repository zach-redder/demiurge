import { docOf, type Doc } from "./doc";

/** Turns the plain, well-formed HTML that the Word reader produces into a document. Pictures stay as `imageRef`. */
type El = { tag: string; attrs: Record<string, string>; kids: (El | string)[] };
const unescape = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e: string) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e]!);

function parse(html: string): El {
  const root: El = { tag: "root", attrs: {}, kids: [] }, stack = [root];
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/gi)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) top.kids.push(unescape(m[5]));
    else if (m[1]) { const at = stack.findLastIndex((e) => e.tag === m[2]); if (at > 0) stack.length = at; }
    else {
      const el: El = { tag: m[2].toLowerCase(), attrs: Object.fromEntries([...m[3].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], unescape(a[2])])), kids: [] };
      top.kids.push(el);
      if (!m[4] && !["br", "img", "hr"].includes(el.tag)) stack.push(el);
    }
  }
  return root;
}

type Marks = NonNullable<Doc["marks"]>;
const markFor: Record<string, string> = { strong: "bold", b: "bold", em: "italic", i: "italic", s: "strike", del: "strike", code: "code" };
const BLOCKS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table", "blockquote", "pre", "hr"]);

function inline(kids: El["kids"], marks: Marks = []): Doc[] {
  return kids.flatMap((k): Doc[] => {
    if (typeof k === "string") return k ? [{ type: "text", text: k, ...(marks.length ? { marks } : {}) }] : [];
    if (k.tag === "br") return [{ type: "hardBreak" }];
    if (k.tag === "img") return [{ type: "imageRef", attrs: { src: k.attrs.src ?? "", caption: k.attrs.alt ?? "" } }];
    if (k.tag === "a" && /^(https?:|mailto:)/i.test(k.attrs.href ?? "")) return inline(k.kids, [...marks, { type: "link", attrs: { href: k.attrs.href } }]);
    return inline(k.kids, markFor[k.tag] ? [...marks, { type: markFor[k.tag] }] : marks);
  });
}
function split(nodes: Doc[]): Doc[] {
  const out: Doc[] = [];
  let run: Doc[] = [];
  const flush = () => { if (run.some((n) => n.type !== "text" || n.text?.trim())) out.push({ type: "paragraph", content: run }); run = []; };
  for (const n of nodes) if (n.type === "imageRef") { flush(); out.push(n); } else run.push(n);
  flush();
  return out;
}
function blocks(kids: El["kids"]): Doc[] {
  const out: Doc[] = [];
  let loose: El["kids"] = [];
  const flush = () => { out.push(...split(inline(loose))); loose = []; };
  for (const k of kids) {
    if (typeof k === "string" || !BLOCKS.has(k.tag)) { loose.push(k); continue; }
    flush();
    const inner = () => { const c = blocks(k.kids); return c.length ? c : [{ type: "paragraph" }]; };
    if (/^h\d$/.test(k.tag)) {
      const all = inline(k.kids), text = all.filter((n) => n.type !== "imageRef");
      if (text.some((n) => n.text?.trim())) out.push({ type: "heading", attrs: { level: Math.min(Number(k.tag[1]), 4) }, content: text });
      out.push(...all.filter((n) => n.type === "imageRef"));
    } else if (k.tag === "ul" || k.tag === "ol") {
      out.push({ type: k.tag === "ul" ? "bulletList" : "orderedList", content: k.kids.filter((li): li is El => typeof li !== "string").map((li) => { const c = blocks(li.kids); return { type: "listItem", content: c[0]?.type === "paragraph" ? c : [{ type: "paragraph" }, ...c] }; }) });
    } else if (k.tag === "table") {
      const rows: El[] = [], find = (e: El) => { for (const c of e.kids) if (typeof c !== "string") { if (c.tag === "tr") rows.push(c); else find(c); } };
      find(k);
      if (rows.length) out.push({ type: "table", content: rows.map((r) => ({ type: "tableRow", content: r.kids.filter((c): c is El => typeof c !== "string").map((c) => {
        const content = blocks(c.kids), span = { ...(c.attrs.colspan ? { colspan: Number(c.attrs.colspan) } : {}), ...(c.attrs.rowspan ? { rowspan: Number(c.attrs.rowspan) } : {}) };
        return { type: c.tag === "th" ? "tableHeader" : "tableCell", ...(Object.keys(span).length ? { attrs: span } : {}), content: content.length ? content : [{ type: "paragraph" }] };
      }) })) });
    } else if (k.tag === "blockquote") out.push({ type: "blockquote", content: inner() });
    else if (k.tag === "hr") out.push({ type: "horizontalRule" });
    else out.push(...split(inline(k.kids)));
  }
  flush();
  return out;
}
export const fromHtml = (html: string): Doc => docOf(...blocks(parse(html).kids));
