import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { extensions } from "@/components/editor/extensions";
import { asScript, ghostOf, pressEnter, pressTab, ScriptKeys } from "@/components/editor/script";
import { docOf, paragraph, type Doc } from "@/lib/doc";
import type { ScriptMode } from "@/lib/work";

let editor: Editor; afterEach(() => editor?.destroy());
const line = (kind: string, text = ""): Doc => ({ type: "line", attrs: { kind }, ...(text ? { content: [{ type: "text", text }] } : {}) });
const names = () => ["Mara Venn"];
const open = (mode: ScriptMode, doc: Doc | null = null) => { editor = new Editor({ content: asScript(doc, mode), extensions: [...extensions(), ScriptKeys.configure({ mode, names })] }); editor.commands.setTextSelection(editor.state.doc.content.size - 1); return { mode, names }; };
const shape = () => (editor.getJSON() as Doc).content!.map((n) => (n.type === "line" ? `${n.attrs!.kind}: ${n.content?.[0].text ?? ""}` : n.type === "cue" ? n.content!.map((c) => c.content?.[0].text ?? "").join(" | ") : n.type));
const type = (t: string) => editor.commands.insertContent({ type: "text", text: t });

describe("a screenplay", () => {
  it("goes from heading to action to speech with Enter and Tab", () => {
    const o = open("screenplay"); type("INT. DOCK"); pressEnter(editor, o); type("Rain."); pressEnter(editor, o); pressTab(editor, o); type("MARA"); pressEnter(editor, o); type("Go."); pressEnter(editor, o); pressEnter(editor, o); type("She runs.");
    expect(shape()).toEqual(["heading: INT. DOCK", "action: Rain.", "character: MARA", "dialogue: Go.", "action: She runs."]);
  });
  it("knows a heading and a cut by how they're written", () => {
    const o = open("screenplay", docOf(line("action", "ext. pier - night"))); pressEnter(editor, o); type("CUT TO:"); pressEnter(editor, o); expect(shape()).toEqual(["heading: ext. pier - night", "transition: CUT TO:", "heading: "]);
  });
  it("finishes a name already in the cast, only when Tab asks for it", () => {
    const o = open("screenplay", docOf(line("character", "mar"))); expect(ghostOf(editor.state, o)).toBe("a Venn"); pressTab(editor, o); expect(shape()).toEqual(["character: mara Venn"]); pressTab(editor, o); expect(shape()[0]).toMatch(/^transition/);
  });
  it("splits a line in the middle without changing its kind", () => {
    const o = open("screenplay", docOf(line("dialogue", "one two"))); editor.commands.setTextSelection(5); pressEnter(editor, o); expect(shape()).toEqual(["dialogue: one ", "dialogue: two"]);
  });
  it("goes back with Shift and Tab", () => { const o = open("screenplay", docOf(line("character"))); pressTab(editor, o, true); expect(shape()).toEqual(["action: "]); });
  it("turns paragraphs into lines and keeps everything else", () => {
    open("screenplay", docOf({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "INT. A" }] }, paragraph("b"), { type: "image", attrs: { assetId: "x", caption: "" } }));
    expect(shape()).toEqual(["heading: INT. A", "action: b", "image", "action: "]); // Somewhere to write below the picture
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: "paragraph", content: [{ type: "text", text: "pasted" }] }); expect(shape()).toContain("action: pasted");
  });
});
describe("two columns", () => {
  it("moves across, then down to a new row", () => { const o = open("columns"); editor.commands.setTextSelection(2); type("Map"); pressEnter(editor, o); type("Hello"); pressEnter(editor, o); type("Face"); pressTab(editor, o); type("Bye"); expect(shape()).toEqual(["Map | Hello", "Face | Bye"]); pressTab(editor, o, true); type("!"); expect(shape()[1]).toBe("!Face | Bye"); });
});
describe("verse", () => {
  it("keeps every space, indent and empty line", () => {
    const o = open("verse"); type("one"); pressEnter(editor, o); pressEnter(editor, o); pressTab(editor, o); type("two   gap"); expect(shape()).toEqual(["text: one", "text: ", "text:     two   gap"]);
    const again = new Editor({ content: editor.getHTML(), extensions: extensions() }); expect(again.getJSON()).toEqual(editor.getJSON()); again.destroy();
    pressTab(editor, o, true); expect(shape()[2]).toBe("text: two   gap");
  });
});
describe("any page", () => {
  it("can hold script lines without losing them", () => { const doc = docOf(line("character", "MARA"), line("dialogue", "Hi")); editor = new Editor({ content: doc, extensions: extensions() }); expect(shape()).toEqual(["character: MARA", "dialogue: Hi"]); });
});
