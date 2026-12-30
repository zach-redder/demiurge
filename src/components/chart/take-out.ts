import { safeName } from "@/lib/markdown";
import type { Point } from "@/lib/chart";

/** Turns the map on screen into a file that needs nothing from the site: colors, letters and pictures are all inside it. */
const dataUrl = async (url: string) => {
  const r = await fetch(url); if (!r.ok) throw new Error("A picture on this map couldn’t be read. Check your connection and try again.");
  const blob = await r.blob(); return new Promise<string>((done, fail) => { const f = new FileReader(); f.onload = () => done(String(f.result)); f.onerror = () => fail(new Error("A picture on this map couldn’t be read.")); f.readAsDataURL(blob); });
};
const covers = (range: string, codes: Set<number>) => !range || range.split(",").some((part) => { const [a, b] = part.trim().replace(/^u\+/i, "").split("-"), from = parseInt(a.replace(/\?/g, "0"), 16), to = parseInt(b ?? a.replace(/\?/g, "F"), 16); for (const c of codes) if (c >= from && c <= to) return true; return false; });

/** Only the letters the map uses, from the fonts the page already has. */
async function lettersFor(svg: SVGSVGElement) {
  const wanted = new Map<string, Set<number>>();
  for (const t of svg.querySelectorAll<SVGTextElement>("text")) for (const f of getComputedStyle(t).fontFamily.split(",").slice(0, 1)) { const name = f.trim().replace(/["']/g, ""), set = wanted.get(name) ?? new Set<number>(); for (const c of t.textContent ?? "") set.add(c.codePointAt(0)!); wanted.set(name, set); }
  const rules: { css: string; url: string }[] = [];
  for (const sheet of document.styleSheets) {
    let list: CSSRuleList; try { list = sheet.cssRules; } catch { continue; }
    for (const r of list) if (r instanceof CSSFontFaceRule) { const s = r.style, name = s.getPropertyValue("font-family").replace(/["']/g, ""), codes = wanted.get(name), src = /url\(["']?([^"')]+)/.exec(s.getPropertyValue("src"))?.[1]; if (codes && src && covers(s.getPropertyValue("unicode-range"), codes)) rules.push({ url: new URL(src, sheet.href ?? location.href).href, css: `font-family:"${name}";font-style:${s.getPropertyValue("font-style") || "normal"};font-weight:${s.getPropertyValue("font-weight") || "400"};${s.getPropertyValue("unicode-range") ? `unicode-range:${s.getPropertyValue("unicode-range")};` : ""}` }); }
  }
  return (await Promise.all(rules.map(async (r) => `@font-face{${r.css}src:url(${await dataUrl(r.url)}) format("woff2");}`))).join("");
}

export async function svgOf(live: SVGSVGElement, [w, h]: Point): Promise<string> {
  const copy = live.cloneNode(true) as SVGSVGElement, look = getComputedStyle(live), known = new Map<string, string>();
  const plain = (text: string): string => text.replace(/var\((--[\w-]+)\)/g, (_, name: string) => { let v = known.get(name); if (v === undefined) { v = look.getPropertyValue(name).trim(); known.set(name, v); } return v.includes("var(") ? plain(v) : v; });
  for (const x of copy.querySelectorAll("[data-ui]")) x.remove();
  const pictures: Promise<void>[] = [];
  for (const x of copy.querySelectorAll("*")) {
    for (const a of [...x.attributes]) if (a.name === "class" || a.name.startsWith("data-") || a.name === "tabindex" || a.name === "role" || a.name.startsWith("aria-")) x.removeAttribute(a.name); else if (a.value.includes("var(")) x.setAttribute(a.name, a.name === "style" ? plain(a.value).replace(/"/g, "'") : plain(a.value));
    if (x.localName === "image") pictures.push(dataUrl(new URL(x.getAttribute("href")!, location.href).href).then((u) => x.setAttribute("href", u)));
  }
  for (const a of [...copy.attributes]) if (a.name !== "viewBox") copy.removeAttribute(a.name);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg"); copy.setAttribute("viewBox", `0 0 ${w} ${h}`); copy.setAttribute("width", String(w)); copy.setAttribute("height", String(h));
  const [letters] = await Promise.all([lettersFor(live), ...pictures]);
  if (letters) { const style = document.createElementNS("http://www.w3.org/2000/svg", "style"); style.textContent = letters; copy.prepend(style); }
  return new XMLSerializer().serializeToString(copy);
}
const send = (blob: Blob, name: string) => { const href = URL.createObjectURL(blob), a = document.createElement("a"); a.href = href; a.download = name; a.click(); window.setTimeout(() => URL.revokeObjectURL(href), 60_000); };

/** Saves the map as a file. `across` is the longest side of a PNG, in pixels. */
export async function takeOut(live: SVGSVGElement, size: Point, title: string, kind: "svg" | "png", across = 4096) {
  const text = await svgOf(live, size), name = safeName(title || "Map"), file = new Blob([text], { type: "image/svg+xml;charset=utf-8" });
  if (kind === "svg") return send(file, `${name}.svg`);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode().catch(() => { throw new Error("This browser couldn’t draw the picture. Try the SVG instead."); });
    const k = across / Math.max(...size), canvas = document.createElement("canvas"); canvas.width = Math.round(size[0] * k); canvas.height = Math.round(size[1] * k);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png")); if (!png) throw new Error("The picture is too large for this browser. Choose a smaller size.");
    send(png, `${name}.png`);
  } finally { URL.revokeObjectURL(url); }
}
