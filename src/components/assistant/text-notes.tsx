"use client";

import type { Editor } from "@tiptap/core";
import { Popover as RPopover } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { changeFor, notesKey, unlinked, whereIs } from "@/components/editor/notes";
import { cx } from "@/components/ui/cx";
import { floating } from "@/components/ui/overlays";
import type { OpenText } from "@/lib/editor-desk";
import { useAssistant } from "./context";
import { NoteCard } from "./note-card";

/** What a text tells the desk about itself. */
export type AboutText = Pick<OpenText, "id" | "title" | "flush"> & { auto?: boolean; facts?: OpenText["facts"]; summary?: { get: () => string; set: (v: string) => void } };

/** Puts one open text on the desk, and draws its notes over it. */
export function TextNotes({ editor, about }: { editor: Editor; about: AboutText }) {
  const { desk, s } = useAssistant(), { id } = about, latest = useRef(about), [open, setOpen] = useState<{ id: string; el: HTMLElement } | null>(null);
  useEffect(() => { latest.current = about; });
  useEffect(() => {
    const show = (from: number, to: number) => { editor.chain().focus(undefined, { scrollIntoView: false }).setTextSelection({ from, to }).run(); const el = editor.view.domAtPos(from).node; (el instanceof HTMLElement ? el : el.parentElement)?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };
    const close = desk.open({
      id, auto: latest.current.auto ?? true, title: () => latest.current.title(), flush: () => latest.current.flush(), facts: () => latest.current.facts?.() ?? { empty: [], linked: [] },
      apply: (n) => {
        if (n.place === "summary") { const box = latest.current.summary, now = box?.get(); if (!box || !now?.includes(n.quote) || n.suggestion === null) return false; box.set(now.replace(n.quote, () => n.suggestion!).replace(/ {2,}/g, " ").trim()); return true; }
        const c = changeFor(editor.state, n); if (!c) return false;
        editor.view.dispatch(c.text ? editor.state.tr.insertText(c.text, c.from, c.to) : editor.state.tr.delete(c.from, c.to)); return true;
      },
      show: (n) => { const w = n.place === "text" ? whereIs(editor.state, n) : null; if (w) show(...w); },
      unlinked: (pages) => unlinked(editor.state.doc, pages, id),
      link: (page, pages) => { const u = unlinked(editor.state.doc, pages, id).find((x) => x.id === page); if (u) editor.view.dispatch(editor.state.tr.replaceWith(u.from, u.to, editor.schema.nodes.mention.create({ id: u.id, title: u.title, label: u.text === u.title ? null : u.text }))); },
    });
    const typed = () => desk.typed(id), focus = () => desk.focus(id); editor.on("update", typed); editor.on("focus", focus);
    return () => { editor.off("update", typed); editor.off("focus", focus); close(); };
  }, [desk, editor, id]);

  const notes = useMemo(() => (s.editing ? s.notes[id] ?? [] : []), [s.editing, s.notes, id]);
  useEffect(() => { if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(notesKey, notes).setMeta("addToHistory", false)); }, [editor, notes]);
  useEffect(() => {
    const dom = editor.view.dom, click = (e: MouseEvent) => { const el = (e.target as HTMLElement).closest<HTMLElement>("[data-note]"); setOpen(el && !(e.target as HTMLElement).closest("a") ? { id: el.dataset.note!, el } : null); }, key = () => setOpen(null);
    dom.addEventListener("click", click); dom.addEventListener("keydown", key); return () => { dom.removeEventListener("click", click); dom.removeEventListener("keydown", key); };
  }, [editor]);
  const note = open && notes.find((n) => n.id === open.id), anchor = useMemo(() => ({ current: open?.el ?? null }), [open]);
  return (
    <RPopover.Root open={Boolean(note)} onOpenChange={(o) => { if (!o) setOpen(null); }}>
      <RPopover.Anchor virtualRef={anchor as React.RefObject<HTMLElement>} />
      <RPopover.Portal>
        <RPopover.Content sideOffset={8} align="start" collisionPadding={8} aria-label="Editor’s note" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()} className={cx(floating, "w-list p-4 font-ui")}>{note && <NoteCard note={note} onDone={() => setOpen(null)} />}</RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}
