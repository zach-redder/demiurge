"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { SquareSplitHorizontalIcon } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { EntrySummary } from "@/components/ui/entry";
import { Icon } from "@/components/ui/icon";
import { HoverPreview } from "@/components/ui/overlays";
import { Picture } from "@/components/ui/picture";
import { useShell, useWorld, type Brief } from "./context";

export function BriefPreview({ entry }: { entry: Brief }) {
  const { lookOf } = useWorld(), { openBeside } = useShell();
  return (
    <div className="grid gap-3">
      {entry.imageId && <Picture id={entry.imageId} alt="" className="max-h-menu w-full rounded-control object-cover" />}
      <EntrySummary title={entry.title} type={lookOf(entry)} summary={entry.summary} canon={entry.canon} />
      <Button size="sm" onClick={() => openBeside(entry.id)} className="justify-self-start"><SquareSplitHorizontalIcon aria-hidden className="size-4" />Open beside</Button>
    </div>
  );
}
export function EntryLink({ entry, children, className }: { entry: Brief; children?: ReactNode; className?: string }) {
  const look = useWorld().lookOf(entry);
  return (
    <HoverPreview preview={<BriefPreview entry={entry} />}>
      <Link href={`/e/${entry.id}`} data-accent={look.accent} className={cx("inline-flex max-w-full items-center gap-2 rounded-control text-text transition-colors hover:text-accent", className)}>
        <Icon name={look.icon} className="size-4 shrink-0 text-accent" />
        <span className="truncate">{children ?? entry.title}</span>
      </Link>
    </HoverPreview>
  );
}
