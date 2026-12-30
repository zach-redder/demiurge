"use client";

import { useCallback, useState } from "react";
import { layLine, type Panel, type Slated } from "@/lib/slate";

export type Size = { width: number; card: number; headliner: number; gap: number; upright: boolean };
/** How much room there is, and how large the design tokens make a title card. */
export function useSize() {
  const [size, setSize] = useState<Size | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    const css = getComputedStyle(document.documentElement), px = (name: string) => parseFloat(css.getPropertyValue(`--spacing-${name}`));
    const card = px("titlecard"), headliner = px("headliner"), gap = px("6"), watch = new ResizeObserver(([e]) => { const width = Math.floor(e.contentRect.width); setSize((was) => (was?.width === width ? was : { width, card, headliner, gap, upright: width < card * 2 + headliner })); });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, size] as const;
}
export const layPanel = <P extends Slated>(panel: Panel<P>, s: Size) => layLine<P>(panel.pieces, panel.range, { width: s.width, card: (p) => (p.headliner ? s.headliner : s.card), gap: s.gap, step: s.card / 2 });
