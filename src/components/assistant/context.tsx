"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Asker } from "@/lib/asker";
import type { AssistantStatus } from "@/lib/assistant";
import { EditorDesk } from "@/lib/editor-desk";
import { EDITING_COOKIE } from "@/lib/panels";

const Ctx = createContext<{ desk: EditorDesk; asker: Asker } | null>(null);
/** Keeps the editor's notes and the conversation above the pages, so moving between them loses nothing. */
export function AssistantProvider({ editing, status, children }: { editing: boolean; status?: AssistantStatus; children: ReactNode }) {
  const [value] = useState(() => {
    const desk = new EditorDesk(editing, { fetch: (u, i) => fetch(u, i), wait: (f, ms) => setTimeout(f, ms), stopWaiting: (t) => clearTimeout(t), remember: (on) => { document.cookie = `${EDITING_COOKIE}=${Number(on)}; path=/; max-age=31536000; samesite=lax`; } });
    if (status) desk.state = { ...desk.state, status };
    return { desk, asker: new Asker((u, i) => fetch(u, i), () => void desk.refreshStatus()) };
  });
  useEffect(() => { void value.desk.refreshStatus(); }, [value]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
const nothing = () => () => {}, none = () => null;
export function useAssistant() {
  const v = useContext(Ctx); if (!v) throw new Error("useAssistant needs an AssistantProvider.");
  return { ...v, s: useSyncExternalStore(v.desk.subscribe, v.desk.snapshot, v.desk.snapshot) };
}
/** The same, for parts that also stand where there is no assistant. */
export function useAssistantMaybe() {
  const v = useContext(Ctx), s = useSyncExternalStore(v?.desk.subscribe ?? nothing, v?.desk.snapshot ?? none, v?.desk.snapshot ?? none); return v && s ? { ...v, s } : null;
}
export function useAnswers() { const { asker } = useAssistant(); return useSyncExternalStore(asker.subscribe, asker.snapshot, asker.snapshot); }
