"use client";

import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useEffect, useState } from "react";
import { cx } from "@/components/ui/cx";
import { countWords } from "@/lib/doc";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const scrollTo = (el: Element | null | undefined) => el?.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "center" });

/** The headings of the text, live as you write. */
export function Outline({ editor }: { editor: Editor }) {
  const list = useEditorState({ editor, selector: ({ editor: e }) => {
    const found: { text: string; level: number; pos: number }[] = [];
    e.state.doc.forEach((n, pos) => { if (n.type.name === "heading" && n.textContent) found.push({ text: n.textContent, level: n.attrs.level as number, pos }); });
    return found;
  } });
  if (!list.length) return <p className="px-4 text-ui-sm text-muted">Headings you add to the text show up here.</p>;
  return (
    <ul className="grid px-2">
      {list.map((h) => <li key={h.pos}><button type="button" onClick={() => scrollTo(editor.view.nodeDOM(h.pos) as Element)} className={cx("flex min-h-8 w-full items-center rounded-control px-2 text-left text-ui-sm text-muted transition-colors hover:bg-raised hover:text-text max-md:min-h-touch", h.level === 3 && "pl-6", h.level > 3 && "pl-8")}><span className="truncate">{h.text}</span></button></li>)}
    </ul>
  );
}
/** Counted a moment after you stop typing, so it never slows the typing itself. */
export function WordCount({ editor }: { editor: Editor }) {
  const [words, setWords] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const count = (wait: number) => { clearTimeout(timer); timer = setTimeout(() => setWords(countWords(editor.getText({ blockSeparator: "\n" }))), wait); }, later = () => count(400);
    count(0);
    editor.on("update", later);
    return () => { clearTimeout(timer); editor.off("update", later); };
  }, [editor]);
  return words === null ? null : <span className="tabular-nums">{words.toLocaleString("en")} {words === 1 ? "word" : "words"}</span>;
}
