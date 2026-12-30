"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { CopyIcon, FlagIcon, ArrowDownIcon, ArrowSquareOutIcon, ArrowUpIcon, ClockCounterClockwiseIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import type { MenuItem } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { useWorld, type EntryType } from "@/components/world/context";
import { childrenOf } from "@/lib/work-state";
import type { WorkState, WorkStore } from "@/lib/work-store";
import { partsIn, type Workspace } from "@/lib/work";
import type { WorkPart } from "@/server/world/work";

export type WorkValue = {
  store: WorkStore; s: WorkState; root: WorkPart; kind: Workspace; view: string; part: string | null;
  /** Opens another view, another part, or both */ go: (to: { view?: string; part?: string | null }) => void;
  flag: (part: WorkPart) => void;
};
export const WorkCtx = createContext<WorkValue | null>(null);
export function useWork() { const v = useContext(WorkCtx); if (!v) throw new Error("useWork needs a workspace around it."); return v; }

const naming: Record<string, string> = { beat_card: "beat card", web_page: "page", reference_sheet: "sheet" };
export const nounOf = (type: EntryType | undefined) => naming[type?.key ?? ""] ?? type?.name.toLowerCase() ?? "part";
/** Reading and writing a part's facts by their key, whatever the owner has renamed them to. */
export function useFacts() {
  const { typeOf } = useWorld(), { store } = useWork();
  return useMemo(() => {
    const field = (p: WorkPart, key: string) => typeOf(p.typeId)?.fields.find((f) => f.key === key);
    return {
      field, value: (p: WorkPart, key: string) => { const f = field(p, key); return f ? p.fields[f.id] : undefined; },
      text: (p: WorkPart, key: string) => { const f = field(p, key), v = f && p.fields[f.id]; return v === undefined || v === null ? "" : String(v); },
      number: (p: WorkPart, key: string) => { const f = field(p, key), v = f && Number(p.fields[f.id]); return v && Number.isFinite(v) ? v : 0; },
      linked: (p: WorkPart, key: string) => { const f = field(p, key); return (f && p.links[f.id]) || []; },
      set: (p: WorkPart, key: string, v: string | number | boolean | null) => { const f = field(p, key); if (f) store.save(p.id, { fields: { [f.id]: v } }); },
      title: (p: WorkPart) => p.title || `Untitled ${nounOf(typeOf(p.typeId))}`,
    };
  }, [typeOf, store]);
}
export const mayHold = (kind: Workspace, parent: WorkPart, child: string | null) => (partsIn[parent.parentId === null ? `piece:${kind}` : parent.key ?? ""] ?? []).includes(child ?? "");

/** What can be done to a part from any of the lists it appears in. */
export function usePartMenu() {
  const { store, s, root, part, go, flag } = useWork(), router = useRouter(), toast = useToast(), { title } = useFacts();
  const remove = useCallback((p: WorkPart) => {
    const beside = childrenOf(s, p.parentId ?? "", p.key ?? undefined), at = beside.findIndex((x) => x.id === p.id);
    if (part === p.id) go({ part: (beside[at + 1] ?? beside[at - 1])?.id ?? null });
    store.do({ op: "part.remove", id: p.id });
    toast({ title: `${title(p)} is in the trash`, action: { label: "Undo", onClick: () => store.do({ op: "part.restore", id: p.id }) } });
  }, [store, s, part, go, toast, title]);
  const nudge = useCallback((p: WorkPart, by: number) => { const beside = childrenOf(store.state, p.parentId ?? ""), same = beside.filter((x) => x.key === p.key), next = same[same.findIndex((x) => x.id === p.id) + by]; if (next && p.parentId) store.do({ op: "part.move", id: p.id, parentId: p.parentId, index: beside.filter((x) => x.id !== p.id).findIndex((x) => x.id === next.id) + (by > 0 ? 1 : 0) }); }, [store]);
  const copy = useCallback((p: WorkPart, name = `${title(p)}, copy`) => { const newId = crypto.randomUUID(); store.do({ op: "part.copy", id: p.id, newId, title: name }); go({ part: newId }); }, [store, go, title]);
  const visit = async (href: string) => { if (await store.flush()) router.push(href); else toast({ title: "Not saved yet", description: "Your last change hasn’t reached the server. Try again in a moment.", error: true }); };
  const menu = (p: WorkPart): MenuItem[] => [
    { label: "Move up", icon: <ArrowUpIcon />, keys: "Alt ↑", onSelect: () => nudge(p, -1) }, { label: "Move down", icon: <ArrowDownIcon />, keys: "Alt ↓", onSelect: () => nudge(p, 1) },
    { label: "Make a copy", icon: <CopyIcon />, onSelect: () => copy(p) }, { label: "Flag", icon: <FlagIcon />, onSelect: () => flag(p) }, "divider",
    { label: "Open as a page", icon: <ArrowSquareOutIcon />, onSelect: () => void visit(`/e/${p.id}`) }, { label: "History", icon: <ClockCounterClockwiseIcon />, onSelect: () => void visit(`/e/${p.id}/history`) }, "divider",
    { label: "Move to trash", icon: <TrashIcon />, danger: true, onSelect: () => remove(p) },
  ];
  /** Alt and an arrow moves the row that has the keyboard. */
  const keys = (p: WorkPart) => (e: React.KeyboardEvent) => { if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); nudge(p, e.key === "ArrowUp" ? -1 : 1); } };
  return { menu, keys, remove, copy, visit, isRoot: (p: WorkPart) => p.id === root.id };
}
