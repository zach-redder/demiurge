"use client";

import { CaretLeftIcon, CaretRightIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { Dialog } from "radix-ui";
import { useEffect, useState } from "react";
import { IconButton } from "@/components/ui/button";
import { returnFocus } from "@/components/ui/return-focus";
import type { Panel } from "@/lib/slate";
import { layPanel, useSize } from "./use-size";
import { CardFace, type SlatePiece } from "./slate-card";
import { SlatePanel, type Meeting } from "./slate-panel";

/** The slate as a show: one phase fills the screen, and the next arrives slowly. */
export function Presentation({ panels, meetings, start, onClose }: { panels: Panel<SlatePiece>[]; meetings: Meeting[]; start: number; onClose: () => void }) {
  const [at, setAt] = useState(Math.min(start, panels.length - 1)), [ref, size] = useSize(), panel = panels[at];
  const go = (by: number) => setAt((i) => Math.max(0, Math.min(panels.length - 1, i + by)));
  useEffect(() => {
    // Full screen is a bonus; where it isn't allowed, the show still covers the page.
    void document.documentElement.requestFullscreen?.().catch(() => {});
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Content ref={ref} {...returnFocus} aria-describedby={undefined} className="fixed inset-0 z-50 overflow-y-auto bg-canvas outline-none"
          onKeyDown={(e) => { const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, " ": 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (by && !(e.key === " " && e.target instanceof HTMLButtonElement)) { e.preventDefault(); go(by); } }}>
          <Dialog.Title className="sr-only">Release slate, {panel.title}</Dialog.Title>
          {size && <div key={panel.id} className="animate-crossing"><SlatePanel full panel={panel} meetings={meetings} sizes={size} line={size.upright ? null : layPanel(panel, size)} card={(p, left) => <CardFace still piece={p} left={left} />} /></div>}
          <div className="fixed bottom-4 right-4 flex items-center gap-1 rounded-card bg-canvas/70 text-ui-xs text-muted">
            <IconButton label="Previous" disabled={!at} onClick={() => go(-1)}><CaretLeftIcon /></IconButton><span aria-live="polite">{at + 1} of {panels.length}</span><IconButton label="Next" disabled={at === panels.length - 1} onClick={() => go(1)}><CaretRightIcon /></IconButton>
            <Dialog.Close asChild><IconButton label="Stop presenting"><XIcon /></IconButton></Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
