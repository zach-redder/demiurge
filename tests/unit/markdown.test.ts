import { describe, expect, it } from "vitest";
import { docOf, type Doc } from "@/lib/doc";
import { fromMarkdown, safeName, splitFrontMatter, toMarkdown } from "@/lib/markdown";

const strip = (n: Doc): Doc => JSON.parse(JSON.stringify(n, (k, v) => (k === "id" || k === "embed" ? undefined : v === null ? undefined : v)));
const roundTrip = (md: string) => toMarkdown(fromMarkdown(md));

describe("Markdown", () => {
  it.each([
    "# One\n\nPlain **bold**, *italic*, ~~gone~~ and `code`.",
    "- a\n- b\n  - c\n  - d\n- e",
    "3. three\n4. four",
    "- [x] done\n- [ ] not yet",
    "> quoted\n>\n> twice",
    "> [!warning]\n> Careful.",
    "```js\nconst a = 1;\n```",
    "| A | B |\n| --- | --- |\n| 1 | two \\| three |",
    "See [[Harrowmere]] and [[Ilse Varnholt|her]].",
    "[a link](https://example.com/x)",
    "above\n\n---\n\nbelow",
    "<details>\n<summary>More</summary>\n\nHidden text.\n\n</details>",
    "![[Harrowmere]]",
  ])("keeps its meaning both ways: %j", (md) => {
    expect(roundTrip(md)).toBe(md);
  });
  it("keeps characters that look like Markdown", () => {
    const text = "2 * 3 * 4 = [24] _really_ <b> `tick` \\ done";
    const doc = docOf({ type: "paragraph", content: [{ type: "text", text }] }, { type: "paragraph", content: [{ type: "text", text: "# not a heading" }] }, { type: "paragraph", content: [{ type: "text", text: "1. not a list" }] });
    const back = fromMarkdown(toMarkdown(doc));
    expect(back.content!.map((p) => p.content!.map((c) => c.text).join(""))).toEqual([text, "# not a heading", "1. not a list"]);
  });
  it("moves spaces outside marks", () => {
    expect(toMarkdown(docOf({ type: "paragraph", content: [{ type: "text", text: "a" }, { type: "text", text: " bold ", marks: [{ type: "bold" }] }, { type: "text", text: "b" }] }))).toBe("a **bold** b");
  });
  it("reads wiki links with folders, headings and names", () => {
    const [p] = fromMarkdown("[[Places/Harrowmere.md#History|the moon]] but not [[ ]]").content!;
    expect(strip(p).content![0]).toEqual({ type: "mention", attrs: { title: "Harrowmere", label: "the moon" } });
  });
  it("splits pictures out of a paragraph", () => {
    const doc = fromMarkdown("Before ![a map](img/my%20map.png) after");
    expect(doc.content!.map((n) => n.type)).toEqual(["paragraph", "imageRef", "paragraph"]);
    expect(doc.content![1].attrs).toEqual({ src: "img/my map.png", caption: "a map" });
  });
  it("drops scripts and unsafe links", () => {
    const json = JSON.stringify(fromMarkdown("<script>alert(1)</script>\n\n[x](javascript:alert(1))"));
    expect(json).not.toMatch(/javascript:|<script/);
  });
});

describe("front matter", () => {
  it("reads the common forms", () => {
    expect(splitFrontMatter('---\ntitle: "A: B"\ntags: [one, "two"]\naliases:\n  - X\n  - Y\n---\nBody')).toEqual({ data: { title: "A: B", tags: ["one", "two"], aliases: ["X", "Y"] }, content: "Body" });
  });
  it("leaves ordinary text alone", () => { expect(splitFrontMatter("---\nnot closed").content).toBe("---\nnot closed"); });
});

it("makes safe file names", () => {
  expect(safeName('a/b\\c: "d"?')).toBe("a b c d");
  expect(safeName("...")).toBe("Untitled");
});

describe("scripts and verse", () => {
  const line = (kind: string, text: string) => ({ type: "line", attrs: { kind }, ...(text ? { content: [{ type: "text", text }] } : {}) });
  it("keeps names with what they say, and headings apart", () => {
    expect(toMarkdown(docOf(line("heading", "int. dock"), line("action", "Rain."), line("character", "Mara"), line("parenthetical", "(low)"), line("dialogue", "Go.")))).toBe("## INT. DOCK\n\nRain.\n\n**MARA**  \n*(low)*  \nGo.");
  });
  it("keeps verse exactly: indents, gaps and stanza breaks", () => {
    expect(toMarkdown(docOf(line("text", "one"), line("text", "    two  gap"), line("text", ""), line("text", "three")))).toBe("one  \n\u00a0\u00a0\u00a0\u00a0two\u00a0\u00a0gap\n\nthree");
  });
  it("writes two columns as a table", () => {
    const cue = (a: string, b: string) => ({ type: "cue", content: [{ type: "seen", content: [{ type: "text", text: a }] }, { type: "heard", content: [{ type: "text", text: b }] }] });
    expect(toMarkdown(docOf(cue("Map", "Hello"), cue("Face", "Bye")))).toBe("| See | Hear |\n| --- | --- |\n| Map | Hello |\n| Face | Bye |");
  });
});
