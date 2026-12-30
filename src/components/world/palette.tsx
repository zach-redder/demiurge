"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { CommandPalette, type PaletteAction } from "@/components/ui/command-palette";
import { standsAlone } from "@/lib/work";
import { useWorld } from "./context";
import { HitRow, useSearch } from "./page-picker";

/** Finds any page and runs any command. */
export function Palette({ open, onOpenChange, actions, onNew }: { open: boolean; onOpenChange: (o: boolean) => void; actions: PaletteAction[]; onNew: (start: { typeId?: string; title?: string }) => void }) {
  const router = useRouter(), { types } = useWorld(), [q, setQ] = useState(""), { items, loading, failed } = useSearch(q, { limit: q.trim() ? 10 : 5 }, open), name = q.trim();
  const all = useMemo<PaletteAction[]>(() => [
    ...actions,
    ...types.filter((t) => standsAlone(t) && t.key !== "inbox").map((t) => ({ group: "Create", label: `New ${t.name.toLowerCase()}`, icon: t.icon, onlyWhenTyped: true, run: () => onNew({ typeId: t.id }) })),
  ], [actions, types, onNew]);
  const more = name ? [{ id: "search-all", node: <span className="text-muted">See everything that matches “{name}”</span>, run: () => router.push(`/search?q=${encodeURIComponent(name)}`) }] : [];
  return <CommandPalette open={open} onOpenChange={onOpenChange} actions={all} onQuery={setQ} note={loading ? "Searching" : failed ? "The search didn’t go through. Check your connection." : undefined}
    results={[...items.map((h) => ({ id: h.id, node: <HitRow hit={h} />, run: () => router.push(`/e/${h.id}`) })), ...(items.length ? more : [])]} />;
}
