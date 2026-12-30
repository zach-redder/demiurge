"use client";

import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import type { TypeLook } from "@/components/ui/entry";
import type { FullCalendar } from "@/lib/calendar";
import type { Accent } from "@/components/ui/cx";
import type { Brief } from "@/server/world/entries";
import type { Pinned } from "@/server/world/search";
import type { EntryType, RelationType } from "@/server/world/universe";

export type { Brief, EntryType, RelationType };
type World = { types: EntryType[]; relations: RelationType[]; tags: string[]; pinned: Pinned; calendar: FullCalendar };
type Value = World & { typeOf: (id: string) => EntryType | undefined; lookOf: (e: { typeId: string; accent?: string | null; icon?: string | null }) => TypeLook; key: (key: string) => EntryType | undefined };

const Ctx = createContext<Value | null>(null);
/** The owner's types, relations and tags, which nearly every screen needs. */
export function WorldProvider({ types, relations, tags, pinned, calendar, children }: World & { children: ReactNode }) {
  const value = useMemo<Value>(() => {
    const byId = new Map(types.map((t) => [t.id, t]));
    return {
      types, relations, tags, pinned, calendar, typeOf: (id) => byId.get(id), key: (k) => types.find((t) => t.key === k),
      lookOf: (e) => { const t = byId.get(e.typeId); return { name: t?.name ?? "Page", icon: e.icon ?? t?.icon ?? "question", accent: (e.accent as Accent) ?? t?.accent ?? "faint", face: t?.face ?? "reading" }; },
    };
  }, [types, relations, tags, pinned, calendar]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useWorld() { const v = useContext(Ctx); if (!v) throw new Error("useWorld needs a WorldProvider."); return v; }

export type AsideTab = { value: string; label: string; content: ReactNode };
type ShellValue = {
  newPage: (start?: { typeId?: string; title?: string }) => void; capture: () => void; openBeside: (id: string) => void;
  setAside: (tabs: AsideTab[] | null) => void; focus: boolean; setFocus: (on: boolean) => void;
  /** Where the open page shows whether it is saved. */
  slot: HTMLElement | null;
};
export const ShellContext = createContext<ShellValue>({ newPage: () => {}, capture: () => {}, openBeside: () => {}, setAside: () => {}, focus: false, setFocus: () => {}, slot: null });
export const useShell = () => useContext(ShellContext);

/** Fills the side panel while this page is open. */
export function useAside(tabs: AsideTab[]) {
  const { setAside } = useShell();
  useEffect(() => { setAside(tabs); return () => setAside(null); }, [tabs, setAside]);
}
