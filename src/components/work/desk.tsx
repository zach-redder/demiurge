"use client";

import { ListIcon, SlidersHorizontalIcon } from "@phosphor-icons/react/dist/ssr";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Drawer } from "@/components/ui/overlays";
import { useShell } from "@/components/world/context";

/** What there is, what's open, and what's known about it. Where there's no room, the sides become drawers. */
export function Desk({ left, leftName = "Parts", right, rightName = "About this", children }: { left?: (close: () => void) => ReactNode; leftName?: string; right?: ReactNode; rightName?: string; children: ReactNode }) {
  const { focus } = useShell(), [open, setOpen] = useState<"left" | "right" | null>(null), close = () => setOpen(null);
  if (focus) return <div className="mx-auto max-w-focus">{children}</div>;
  return (
    <div className="flex items-start gap-8">
      {left && <div className="sticky top-16 hidden max-h-map w-sidebar shrink-0 overflow-y-auto pb-24 @split:block">{left(close)}</div>}
      <div className="min-w-0 grow">
        {(left || right) && <div className={cx("mb-4 flex justify-between gap-2", right ? "@page:hidden" : "@split:hidden")}>
          {left ? <Button size="sm" className="@split:invisible" onClick={() => setOpen("left")}><ListIcon aria-hidden className="size-4" />{leftName}</Button> : <span />}
          {right && <Button size="sm" onClick={() => setOpen("right")}><SlidersHorizontalIcon aria-hidden className="size-4" />{rightName}</Button>}
        </div>}
        {children}
      </div>
      {right && <div className="sticky top-16 hidden max-h-map w-list shrink-0 overflow-y-auto pb-24 @page:block">{right}</div>}
      {left && <Drawer side="left" title={leftName} open={open === "left"} onOpenChange={(o) => { if (!o) close(); }}><div className="p-2">{left(close)}</div></Drawer>}
      {right && <Drawer side="right" title={rightName} open={open === "right"} onOpenChange={(o) => { if (!o) close(); }}><div className="p-4">{right}</div></Drawer>}
    </div>
  );
}
