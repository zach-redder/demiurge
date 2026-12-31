"use client";

import { FastForwardIcon, PauseIcon, PlayIcon, RewindIcon, SlidersHorizontalIcon, SpeakerHighIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import type { Editor } from "@tiptap/core";
import { useEffect, useSyncExternalStore } from "react";
import { readable } from "@/components/editor/spoken";
import { IconButton } from "@/components/ui/button";
import { Field } from "@/components/ui/inputs";
import { Popover, Tooltip } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { chooseVoice, rates, Reader, type Reading, type Source, type Synth } from "@/lib/speech";

/** The browser's own speech. Without it there are simply no voices. */
function browserSynth(): Synth {
  const s = "speechSynthesis" in window ? window.speechSynthesis : null;
  // Browsers forget a sentence halfway if nothing holds on to it.
  let held: SpeechSynthesisUtterance | null = null, soon: ReturnType<typeof setTimeout>;
  return {
    voices: () => s?.getVoices() ?? [],
    speak: ({ text, rate, voice, onEnd, onError }) => {
      const u = new SpeechSynthesisUtterance(text); held = u; u.rate = rate; u.voice = s!.getVoices().find((v) => v.voiceURI === voice) ?? null; if (u.voice) u.lang = u.voice.lang;
      u.onend = onEnd; u.onerror = (e) => onError(e.error);
      // Said in the same breath as a cancel, some browsers drop it.
      clearTimeout(soon); soon = setTimeout(() => { if (held === u) { s!.resume(); s!.speak(u); } }, 0);
    },
    cancel: () => { held = null; clearTimeout(soon); s?.cancel(); },
  };
}
let reader: Reader | null = null;
const theReader = () => (reader ??= new Reader(browserSynth(), localStorage, navigator.language || "en"));
const quiet: Reading = { on: false, playing: false, title: "", rate: 1, voice: null, trouble: null };
export const useReading = () => useSyncExternalStore((f) => theReader().subscribe(f), () => theReader().snapshot(), () => quiet);

/* Every text on screen that can be read */
const open = new Map<Editor, () => string>(); let current: { editor: Editor; source: Source } | null = null;
export function offer(editor: Editor, title: () => string) {
  open.set(editor, title);
  return () => { open.delete(editor); if (current?.editor === editor) { theReader().gone(current.source); current = null; } };
}
const shown = () => [...open.keys()].filter((e) => !e.isDestroyed && e.view.dom.offsetParent).sort((a, b) => (a.view.dom.compareDocumentPosition(b.view.dom) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
function sourceOf(editor: Editor, from: "start" | "caret") { const source = readable(editor, open.get(editor)?.() ?? "", from); current = { editor, source }; return source; }
/** Reads from the caret, or from the top when nothing has been chosen or the caret is at the very end. */
export function listen(chosen?: Editor) {
  const all = shown(), editor = chosen ?? all.find((e) => e.isFocused) ?? all[0]; if (!editor) return false;
  const { from } = editor.state.selection, mid = Boolean(chosen) || (from > 1 && from < editor.state.doc.content.size - 1);
  theReader().start(sourceOf(editor, mid ? "caret" : "start"), () => { const list = shown(), next = list[list.indexOf(current!.editor) + 1]; return next ? sourceOf(next, "start") : null; });
  return true;
}
/** What the key and the buttons do: start, or pause and go on. */
export const listenOrPause = () => { if (theReader().snapshot().on) theReader().toggle(); else listen(); };

export function ListenButton() {
  const { on, playing } = useReading(), label = !on ? "Read aloud" : playing ? "Pause reading" : "Go on reading";
  return <Tooltip label={label} keys="Alt R"><IconButton label={label} aria-pressed={on} onClick={listenOrPause}><SpeakerHighIcon /></IconButton></Tooltip>;
}

/** The small player at the foot of the window while something is read. */
export function Player() {
  const { on, playing, title, rate, voice, trouble } = useReading();
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const found = () => theReader().voicesChanged(), leave = () => theReader().stop();
    window.speechSynthesis.addEventListener("voiceschanged", found); window.addEventListener("pagehide", leave);
    return () => { window.speechSynthesis.removeEventListener("voiceschanged", found); window.removeEventListener("pagehide", leave); };
  }, []);
  if (!on) return null;
  const r = theReader(), voices = r.voices(), chosen = chooseVoice(voices, voice, navigator.language || "en"), speed = rates.map((x) => ({ value: String(x), label: x === 1 ? "Normal" : `${x} times` }));
  return (
    <section aria-label="Reading aloud" className="fixed inset-x-4 bottom-4 z-40 mx-auto flex w-fit max-w-dialog animate-rise-in flex-wrap items-center justify-center gap-1 rounded-card border bg-overlay p-1 shadow-overlay print:hidden">
      <IconButton label="Back a sentence" onClick={() => r.skip(-1)}><RewindIcon weight="fill" /></IconButton>
      <IconButton label={playing ? "Pause" : "Play"} className="text-brass" onClick={r.toggle}>{playing ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}</IconButton>
      <IconButton label="On a sentence" onClick={() => r.skip(1)}><FastForwardIcon weight="fill" /></IconButton>
      <p role="status" className="min-w-0 max-w-list truncate px-2 text-ui-sm text-muted">{trouble === "failed" ? "The voice stopped. Press play to go on." : trouble ? (voices.length ? "Choose a voice to begin." : "This browser has no voices to read with.") : title || "Untitled"}</p>
      <Popover aria-label="Speed and voice" side="top" align="end" className="grid gap-4" trigger={<IconButton label="Speed and voice"><SlidersHorizontalIcon /></IconButton>}>
        <Field label="Speed">{(c) => <Select id={c.id} value={String(rate)} onValueChange={(v) => r.setRate(Number(v))} options={speed} />}</Field>
        <Field label="Voice" help="Online voices send what they read to the company that made them. The others stay on this computer.">{(c) => <Select {...c} value={chosen?.voiceURI ?? ""} placeholder="Choose a voice" onValueChange={r.setVoice} options={[...voices].sort((a, b) => Number(b.localService) - Number(a.localService) || a.lang.localeCompare(b.lang)).map((v) => ({ value: v.voiceURI, label: `${v.name.replace(/^Microsoft |^Google /, "")}${v.name.includes("(") ? "" : ` (${v.lang})`}${v.localService ? "" : ", online"}` }))} />}</Field>
      </Popover>
      <IconButton label="Stop reading" onClick={r.stop}><XIcon /></IconButton>
    </section>
  );
}
