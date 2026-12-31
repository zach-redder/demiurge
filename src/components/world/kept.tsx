"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/content";
import { SaveIndicator } from "@/components/ui/feedback";
import { useShell } from "@/components/world/context";
import { call } from "@/lib/api";
import { Autosaver, dropDraft, readDraft, type Change, type Draft, type Patch, type SaveStatus } from "@/lib/autosave";

const store = { getItem: (k: string) => localStorage.getItem(k), setItem: (k: string, v: string) => localStorage.setItem(k, v), removeItem: (k: string) => localStorage.removeItem(k) };

/** Keeps something drawn on a whole screen safe: saves as it changes, brings back work that never arrived, and never lets two tabs overwrite each other. */
export function useKept<T>({ id, version, first, url, read, noun, onSaved, onNews }: { id: string; version: number; first: T; /** Where the newest one is read */ url: string; read: (from: Patch) => T | undefined; noun: "map" | "board"; onSaved?: (c: Change) => void; onNews?: (found: { version: number }) => void }) {
  const { slot } = useShell(), [status, setStatus] = useState<SaveStatus>("saved"), [draft, setDraft] = useState<Draft | null>(() => { const d = readDraft(store, id); return d && d.version !== version ? d : null; });
  const done = useEffectEvent((c: Change) => onSaved?.(c));
  const [saver] = useState(() => new Autosaver({ id, version, store, delay: 1200, onStatus: setStatus }));
  const [start] = useState(() => { const d = readDraft(store, id); return d && d.version === version ? d : null; });
  const [opened, setOpened] = useState<{ value: T; round: number }>({ value: (start && read(start.patch)) ?? first, round: 0 });
  const begin = useEffectEvent(() => { if (start && !saver.unsaved && saver.version === start.version) saver.change(start.patch, start.links); });
  useEffect(() => { begin(); }, []);
  /** Coming back to this screen, or finding it changed in another tab. */
  const sync = useEffectEvent(async () => { if (saver.unsaved || saver.status !== "saved") return; const now = await call<{ version: number } & Patch>(url).catch(() => null); if (now && now.version > saver.version && !saver.unsaved) { saver.reset(now.version); onNews?.(now); setOpened((o) => ({ value: read(now) ?? first, round: o.round + 1 })); } });
  useEffect(() => {
    saver.tell((c) => done(c)); queueMicrotask(() => void sync());
    const hide = () => { if (document.visibilityState === "hidden") void saver.flush(true); else void sync(); }, leave = (e: BeforeUnloadEvent) => { if (saver.unsaved) { void saver.flush(true); e.preventDefault(); } };
    document.addEventListener("visibilitychange", hide); window.addEventListener("beforeunload", leave);
    return () => { document.removeEventListener("visibilitychange", hide); window.removeEventListener("beforeunload", leave); saver.close(); };
  }, [saver]);
  const open = (value: T) => setOpened((o) => ({ value, round: o.round + 1 }));
  const trouble = status === "conflict" ? { title: `This ${noun} changed somewhere else`, text: "What you did here isn’t saved yet. Whichever you choose, the other version stays in the history.", keep: "Save mine on top" } : status === "gone" ? { title: `This ${noun} is in the trash`, text: "What you did is kept on this computer. Restore the page, then save again.", keep: "Save again" } : status === "refused" ? { title: "The last change wasn’t accepted", text: "The server couldn’t read it, so it’s kept on this computer. Undo your last change and it will be saved.", keep: null } : null;
  const notices = (
    <>
      {slot && createPortal(<SaveIndicator state={status === "conflict" || status === "gone" || status === "refused" ? "stopped" : status} />, slot)}
      {(trouble || draft) && <div className="absolute inset-x-0 top-0 z-20 mx-auto max-w-palette p-4">
        {trouble ? <div role="alert"><Callout accent="ember" icon="swap" title={trouble.title}><p>{trouble.text}</p>{trouble.keep && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" look="primary" onClick={() => void saver.keepMine()}>{trouble.keep}</Button>{status === "conflict" && <Button size="sm" onClick={() => { saver.reset(saver.version); window.location.reload(); }}>Use the other version</Button>}</div>}</Callout></div>
          : draft && <Callout accent="brass" icon="clock" title="There’s unsaved work from last time"><p>This computer kept changes that never reached the server, and the {noun} has changed since.</p><div className="mt-3 flex gap-2"><Button size="sm" look="primary" onClick={() => { saver.change(draft.patch, draft.links); const kept = read(draft.patch); if (kept) open(kept); setDraft(null); }}>Bring them back</Button><Button size="sm" look="quiet" onClick={() => { dropDraft(store, id); setDraft(null); }}>Discard</Button></div></Callout>}
      </div>}
    </>
  );
  return { saver, opened, open, notices, /** A title typed last time that never arrived */ start };
}
