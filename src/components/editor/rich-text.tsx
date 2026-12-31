"use client";

import { CodeIcon, FlagIcon, LinkIcon, LinkBreakIcon, SparkleIcon, SpeakerHighIcon, TextBIcon, TextItalicIcon, TextStrikethroughIcon } from "@phosphor-icons/react/dist/ssr";
import { usePresenting } from "@/components/world/presenting";
import type { Editor, JSONContent } from "@tiptap/core";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { useRouter } from "next/navigation";
import { Popover as RPopover } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Field, Input } from "@/components/ui/inputs";
import { Dialog, floating } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { TextNotes, type AboutText } from "@/components/assistant/text-notes";
import { useAssistantMaybe } from "@/components/assistant/context";
import { useShell } from "@/components/world/context";
import { BriefPreview } from "@/components/world/entry-link";
import { listen, offer } from "@/components/world/listen";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { getBrief } from "@/components/world/use-brief";
import type { Brief } from "@/components/world/context";
import { messageOf, upload } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import { videoEmbed } from "@/lib/video";
import type { ScriptMode } from "@/lib/work";
import { addVideo } from "@/server/actions/entries";
import { extensions } from "./extensions";
import { flatten, Notes } from "./notes";
import { asScript, ScriptKeys, type ScriptStorage } from "./script";
import { Suggestions } from "./suggest";
import { ToolsContext, type Tools } from "./tools";
import { centre, writing, writingKey } from "./writing";

export type { Editor };
type Props = {
  value: Doc | null; label: string; editable?: boolean; placeholder?: string; className?: string;
  onChange?: (read: () => Doc) => void; onReady?: (editor: Editor | null) => void; onFlag?: (quote: string, apply: (id: string, kind: string) => void) => void; onFlagClick?: (id: string, at: HTMLElement) => void;
  /** Writes lines of a script instead of paragraphs */ script?: ScriptMode; /** Names offered while a script is typed */ names?: () => string[];
  /** Lets the editor read this text and mark it. Left out where there is nothing to edit */ about?: AboutText;
};

export function RichText({ value, label, editable: may = true, placeholder, className, onChange, onReady, onFlag, onFlagClick, script, names, about }: Props) {
  const editable = !usePresenting() && may, router = useRouter(), toast = useToast(), latest = useRef({ onChange, onFlagClick });
  useEffect(() => { latest.current = { onChange, onFlagClick }; });
  const [media, setMedia] = useState<{ kind: "image" | "audio"; multiple: boolean; use: (ids: string[]) => void } | null>(null);
  const [page, setPage] = useState<{ title: string; use: (id: string) => void } | null>(null);
  const [video, setVideo] = useState<{ use: (v: { assetId: string; url: string }) => void } | null>(null);
  const tools = useMemo<Tools>(() => ({ media: (kind, multiple, use) => setMedia({ kind, multiple, use }), page: (title, use) => setPage({ title, use }), video: (use) => setVideo({ use }) }), []);

  const addFiles = async (e: Editor, files: File[], pos: number) => {
    for (const f of files) try {
      const a = await upload(f);
      e.chain().insertContentAt(Math.min(pos, e.state.doc.content.size), { type: a.kind, attrs: { assetId: a.id } }).run();
    } catch (error) { toast({ title: `${f.name} wasn’t added`, description: messageOf(error), error: true }); }
  };
  const self = useRef<Editor | null>(null), noted = Boolean(about && editable);
  const editor = useEditor({
    immediatelyRender: false, editable, content: (script ? asScript(value, script) : value ?? undefined) as JSONContent | undefined,
    extensions: useMemo(() => [...extensions(placeholder, script), ...(editable ? (script ? [Suggestions.extend({ priority: 1100 }).configure({ blocks: false }), ScriptKeys.configure({ mode: script })] : [Suggestions]) : []), ...(noted ? [Notes] : [])], [placeholder, editable, script, noted]),
    editorProps: {
      attributes: { class: cx("prose outline-none", className), "aria-label": label, ...(editable ? { role: "textbox", "aria-multiline": "true" } : { role: "document" }) },
      handleClick: (_, __, event) => {
        const link = (event.target as HTMLElement).closest("a"), flag = (event.target as HTMLElement).closest<HTMLElement>("mark[data-flag]");
        if (link?.hasAttribute("data-mention") && event.button === 0) { event.preventDefault(); if (event.ctrlKey || event.metaKey) window.open(link.href, "_blank", "noopener"); else router.push(new URL(link.href).pathname); return true; }
        if (link && (event.ctrlKey || event.metaKey || !editable)) { window.open(link.href, "_blank", "noopener,noreferrer"); return true; }
        if (flag) latest.current.onFlagClick?.(flag.dataset.flag!, flag);
        return false;
      },
      handlePaste: (view, event) => {
        const e = self.current, files = [...(event.clipboardData?.files ?? [])].filter((f) => /^(image|audio)\//.test(f.type)), text = event.clipboardData?.getData("text/plain").trim() ?? "";
        if (!e || !editable) return false;
        // Word and web pages put a picture of the text beside the text itself; the text wins.
        if (files.length && !text) { void addFiles(e, files, view.state.selection.to); return true; }
        if (/^\S+$/.test(text) && videoEmbed(text) && view.state.selection.empty) {
          void addVideo(text).then((r) => { if (r.id) e.chain().focus().insertContent({ type: "video", attrs: { assetId: r.id, url: text } }).run(); else e.chain().focus().insertContent(text).run(); }).catch(() => e.chain().focus().insertContent(text).run());
          return true;
        }
        return false;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = [...(event.dataTransfer?.files ?? [])];
        if (moved || !files.length || !editable || !self.current) return false;
        event.preventDefault();
        void addFiles(self.current, files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.doc.content.size);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => latest.current.onChange?.(() => e.getJSON() as Doc),
  }, [editable]);
  // A page you leave is kept, but its editor is not. When you come back a new one is made, and it must start from the latest text, not from what the page first loaded.
  const kept = useRef<JSONContent | null>(null);
  useEffect(() => {
    self.current = editor;
    if (editor && kept.current) editor.chain().setMeta("addToHistory", false).setContent(kept.current, { emitUpdate: false }).run();
    onReady?.(editor);
    return () => { if (editor) kept.current = editor.getJSON(); onReady?.(null); };
  }, [editor, onReady]);
  // Anything the assistant may read can be read aloud too.
  const heard = useRef(about); useEffect(() => { heard.current = about; });
  useEffect(() => (editor && about?.id ? offer(editor, () => heard.current?.title() ?? "") : undefined), [editor, about?.id]);
  const { focus, setFocus } = useShell(), leave = useRef(setFocus); useEffect(() => { leave.current = setFocus; });
  useEffect(() => {
    if (!editor || !editable || !focus) return;
    editor.registerPlugin(writing(() => leave.current(false)), (mine, others) => [mine, ...others]); const { view } = editor;
    // On a phone this would throw the keyboard over half the text before anyone asked for it.
    if (matchMedia("(pointer: fine)").matches && !document.activeElement?.closest(".tiptap")) view.focus();
    if (view.hasFocus()) centre(view);
    return () => { if (editor.isDestroyed) return; editor.unregisterPlugin(writingKey); if (view.hasFocus()) requestAnimationFrame(() => { if (!editor.isDestroyed) centre(view); }); };
  }, [editor, editable, focus]);
  // Home's Continue card names the place where the writing stopped. It counts once, so coming back later doesn't jump there again.
  useEffect(() => {
    if (!editor || !editable || !about?.id) return;
    const go = () => {
      const at = new RegExp(`^#at-${about.id}-(\\d+)$`).exec(window.location.hash)?.[1]; if (!at || editor.isDestroyed) return;
      const f = flatten(editor.state.doc); let left = Number(at), pos = 0;
      // Counted without line ends, because empty lines are only in one of the two texts.
      for (let i = 0; i < f.text.length && left > 0; i++) if (f.text[i] !== "\n") { left--; pos = f.at[i] + 1; }
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); editor.chain().setTextSelection(Math.min(pos, editor.state.doc.content.size)).focus(undefined, { scrollIntoView: false }).run(); centre(editor.view);
    };
    // Two frames later the rest of the page has its height.
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(go); }); window.addEventListener("hashchange", go);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", go); };
  }, [editor, editable, about?.id]);
  // The cast can change while a script is open.
  useEffect(() => { const e = self.current; if (script && e) (e.storage as unknown as { scriptKeys: ScriptStorage }).scriptKeys.names = names ?? null; }, [editor, script, names]);

  return (
    <ToolsContext.Provider value={tools}>
      <MentionHover>
        <EditorContent editor={editor} className={editable ? "min-h-menu" : undefined} />
      </MentionHover>
      {editor && editable && <Toolbar editor={editor} onFlag={onFlag} checks={about?.id} />}
      {editor && editable && about && <TextNotes key={about.id} editor={editor} about={about} />}
      {media && <MediaPicker open onOpenChange={(o) => { if (!o) setMedia(null); }} kind={media.kind} multiple={media.multiple} onPick={media.use} />}
      {page && <PagePicker open onOpenChange={(o) => { if (!o) setPage(null); }} title={page.title} onPick={(e) => page.use(e.id)} />}
      {video && <VideoDialog onClose={() => setVideo(null)} onAdd={video.use} />}
    </ToolsContext.Provider>
  );
}

function VideoDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (v: { assetId: string; url: string }) => void }) {
  const [url, setUrl] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    try { const r = await addVideo(url.trim()); if (r.id) { onClose(); onAdd({ assetId: r.id, url: url.trim() }); } else setError(r.error ?? ""); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Add a video">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <Field label="Link" help="From YouTube, Instagram or TikTok" error={error || undefined}>{(c) => <Input {...c} type="url" autoFocus value={url} onChange={(e) => { setUrl(e.target.value); setError(""); }} />}</Field>
        <Button type="submit" look="primary" loading={busy} disabled={!url.trim()} className="justify-self-end">Add video</Button>
      </form>
    </Dialog>
  );
}

function Toolbar({ editor, onFlag, checks }: { editor: Editor; onFlag: Props["onFlag"]; /** The text a passage can be checked in */ checks?: string }) {
  const assistant = useAssistantMaybe();
  const check = () => { const { from, to } = editor.state.selection; void assistant?.desk.check(checks!, editor.state.doc.textBetween(from, to, "\n", (n) => String(n.attrs.label || n.attrs.title || ""))); };
  const [linking, setLinking] = useState<string | null>(null);
  const on = useEditorState({ editor, selector: ({ editor: e }) => ({ bold: e.isActive("bold"), italic: e.isActive("italic"), strike: e.isActive("strike"), code: e.isActive("code"), link: (e.getAttributes("link").href as string | undefined) ?? "" }) });
  const mark = (label: string, active: boolean, run: () => void, icon: React.ReactNode) => <IconButton label={label} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={run}>{icon}</IconButton>;
  const flag = () => {
    const { from, to } = editor.state.selection, quote = editor.state.doc.textBetween(from, to, " ", (n) => String(n.attrs.label || n.attrs.title || ""));
    onFlag?.(quote, (id, kind) => editor.chain().focus().setTextSelection({ from, to: Math.min(to, editor.state.doc.content.size) }).setMark("flag", { id, kind }).setTextSelection(to).run());
  };
  return (
    <BubbleMenu editor={editor} options={{ placement: "top", offset: 8 }} shouldShow={({ editor: e, state }) => e.isEditable && !state.selection.empty && !e.isActive("codeBlock") && !("node" in state.selection)} className="z-30">
      <div role="toolbar" aria-label="Format" className="flex items-center gap-1 rounded-card border bg-overlay p-1 font-ui shadow-overlay">
        {linking !== null ? (
          <form className="flex items-center gap-1" onSubmit={(e) => { e.preventDefault(); const href = linking.trim(); if (href) editor.chain().focus().extendMarkRange("link").setLink({ href: /^[a-z][a-z\d+.-]*:/i.test(href) ? href : `https://${href}` }).run(); setLinking(null); }}>
            <Input aria-label="Web address" autoFocus value={linking} onChange={(e) => setLinking(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setLinking(null); editor.commands.focus(); } }} placeholder="https://" />
            <Button type="submit" size="sm">Link</Button>
          </form>
        ) : (
          <>
            {mark("Bold", on.bold, () => editor.chain().focus().toggleBold().run(), <TextBIcon />)}
            {mark("Italic", on.italic, () => editor.chain().focus().toggleItalic().run(), <TextItalicIcon />)}
            {mark("Strike through", on.strike, () => editor.chain().focus().toggleStrike().run(), <TextStrikethroughIcon />)}
            {mark("Code", on.code, () => editor.chain().focus().toggleCode().run(), <CodeIcon />)}
            {on.link ? mark("Remove the link", true, () => editor.chain().focus().extendMarkRange("link").unsetLink().run(), <LinkBreakIcon />) : mark("Link to a web page", false, () => setLinking(""), <LinkIcon />)}
            {onFlag && mark("Flag", false, flag, <FlagIcon />)}
            {checks && mark("Read aloud from here", false, () => listen(editor), <SpeakerHighIcon />)}
            {checks && assistant?.s.editing && assistant.s.status?.ready && !assistant.s.job && mark("Read this closely", false, check, <SparkleIcon />)}
          </>
        )}
      </div>
    </BubbleMenu>
  );
}

/** One preview card shared by every link in the text, instead of one per link. */
function MentionHover({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState<{ el: HTMLElement; brief: Brief } | null>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const later = (run: () => void, wait: number) => { clearTimeout(timer.current); timer.current = setTimeout(run, wait); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const anchor = useMemo(() => ({ current: shown?.el ?? null }), [shown]);
  return (
    <div
      onMouseOver={(e) => { const el = (e.target as HTMLElement).closest<HTMLElement>("a[data-mention]"), id = el?.getAttribute("href")?.split("/").pop(); if (el && id) later(() => void getBrief(id).then((brief) => { if (brief && el.isConnected) setShown({ el, brief }); }), 300); }}
      onMouseOut={(e) => { if ((e.target as HTMLElement).closest("a[data-mention]")) later(() => setShown(null), 200); }}
      onKeyDown={() => { if (shown) setShown(null); }}
    >
      {children}
      <RPopover.Root open={Boolean(shown)} onOpenChange={(o) => { if (!o) setShown(null); }}>
        <RPopover.Anchor virtualRef={anchor as React.RefObject<HTMLElement>} />
        <RPopover.Portal>
          <RPopover.Content sideOffset={8} align="start" collisionPadding={8} aria-label="Page preview" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()} onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={() => later(() => setShown(null), 200)} className={cx(floating, "w-list p-4 font-ui")}>
            {shown && <BriefPreview entry={shown.brief} />}
          </RPopover.Content>
        </RPopover.Portal>
      </RPopover.Root>
    </div>
  );
}
