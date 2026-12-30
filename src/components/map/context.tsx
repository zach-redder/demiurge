"use client";

import { createContext, useContext } from "react";
import type { Accent } from "@/components/ui/cx";
import type { FullCalendar } from "@/lib/calendar";
import type { Kinds, Model } from "@/lib/compose";
import type { MapEntry, MapObject, Shape, Vec, ViewData } from "@/lib/map";
import type { MapState } from "@/lib/map-state";
import type { MapScene } from "./scene";
import type { MapStore } from "./store";

export type Chosen = { /** What the scene knows it by */ id: string; entryId: string };
/** What the next click on the map does. */
export type Tool = { kind: "choose" } | { kind: "add"; entryId: string; shape: Shape } | { kind: "draw"; entryId: string; objectId: string | null; points: { at: Vec; on?: string }[] } | { kind: "ball"; objectId: string };
export type MapValue = {
  store: MapStore; s: MapState; scene: MapScene | null; model: Model; kinds: Kinds; calendar: FullCalendar;
  view: ViewData; viewId: string | null; setView: (patch: Partial<ViewData>) => void; openView: (id: string | null) => void;
  at: number | null; setAt: (at: number | null) => void;
  chosen: Chosen | null; choose: (c: Chosen | null, fly?: boolean) => void; /** Finds a page on the map and goes there */ goTo: (entryId: string) => boolean;
  building: boolean; tool: Tool; setTool: (t: Tool) => void;
  entryOf: (id: string) => MapEntry | undefined; objectOf: (id: string) => MapObject | undefined; look: (entryId: string) => { icon: string; accent: Accent; name: string };
};
export const MapCtx = createContext<MapValue | null>(null);
export function useMap() { const v = useContext(MapCtx); if (!v) throw new Error("useMap needs the map around it."); return v; }
