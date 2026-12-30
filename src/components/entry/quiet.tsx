"use client";

import type { ComponentProps } from "react";
import { usePresenting } from "@/components/world/presenting";
import { cx } from "@/components/ui/cx";

const quiet = "-mx-2 block w-full rounded-control border border-transparent bg-transparent px-2 transition-colors placeholder:text-faint hover:border-line focus:border-control";
/** Text you can edit where it stands. It grows with what's in it. */
export const QuietText = ({ className, lines, onKeyDown, ...p }: ComponentProps<"textarea"> & { lines?: boolean }) => (
  <textarea rows={1} readOnly={usePresenting()} className={cx(quiet, "field-sizing-content resize-none", className)} onKeyDown={(e) => { if (e.key === "Enter" && !lines) { e.preventDefault(); e.currentTarget.blur(); } onKeyDown?.(e); }} {...p} />
);
export const QuietInput = ({ className, ...p }: ComponentProps<"input">) => <input readOnly={usePresenting()} className={cx(quiet, "h-8 max-md:h-touch", className)} {...p} />;
