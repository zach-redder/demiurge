"use client";

import { useState, type DragEvent } from "react";

export type Where = "before" | "after" | "inside";
let held: { id: string; list: string } | null = null;
/** Dragging things into order. `accepts` says where the held thing may go; keyboards use the row's menu or Alt and the arrows. */
export function useSort(list: string, { accepts = () => ["before", "after"], drop, across = false }: { accepts?: (held: string, over: string) => Where[]; drop: (held: string, over: string, where: Where) => void; /** Things sit beside each other rather than in rows */ across?: boolean }) {
  const [over, setOver] = useState<{ id: string; where: Where } | null>(null), [lifted, setLifted] = useState<string | null>(null);
  const find = (e: DragEvent, id: string): Where | null => {
    if (!held || held.list !== list || held.id === id) return null;
    const can = accepts(held.id, id), b = e.currentTarget.getBoundingClientRect(), at = across ? (e.clientX - b.left) / b.width : (e.clientY - b.top) / b.height;
    const want: Where = can.includes("inside") && (can.length === 1 || (at > 0.25 && at < 0.75)) ? "inside" : at < 0.5 ? "before" : "after";
    return can.includes(want) ? want : can[0] ?? null;
  };
  return {
    lifted, mark: (id: string) => (over?.id === id ? over.where : undefined),
    row: (id: string) => ({
      draggable: true, "data-drop": over?.id === id ? over.where : undefined, "data-lifted": lifted === id || undefined,
      onDragStart: (e: DragEvent) => { e.stopPropagation(); held = { id, list }; setLifted(id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", ""); }, onDragEnd: () => { held = null; setLifted(null); setOver(null); },
      ...target(id),
    }),
    /** Somewhere to drop that can't itself be picked up, such as an empty column */ into: (id: string) => ({ "data-drop": over?.id === id ? over.where : undefined, ...target(id) }),
  };
  function target(id: string) {
    return {
      onDragOver: (e: DragEvent) => { const where = find(e, id); if (!where) return; e.preventDefault(); e.stopPropagation(); if (over?.id !== id || over.where !== where) setOver({ id, where }); },
      onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as globalThis.Node | null)) setOver((o) => (o?.id === id ? null : o)); },
      onDrop: (e: DragEvent) => { const where = find(e, id), what = held?.id; setOver(null); if (!where || !what) return; e.preventDefault(); e.stopPropagation(); drop(what, id, where); },
    };
  }
}
/** The order after moving one thing beside another. */
export function reorder(ids: string[], id: string, over: string, where: Where) { const rest = ids.filter((x) => x !== id); rest.splice(rest.indexOf(over) + (where === "before" ? 0 : 1), 0, id); return rest; }
