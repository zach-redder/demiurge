"use client";

import { Button } from "@/components/ui/button";
import { useWorld } from "@/components/world/context";
import { formatDate } from "@/lib/calendar";
import { yearAt } from "@/lib/people";

/** Chooses a year to see things as they stood then, or all of time at once. */
export function YearBar({ years, at, setAt }: { years: [number, number] | null; at: number | null; setAt: (n: number | null) => void }) {
  const { calendar } = useWorld();
  if (!years) return null;
  const words = at === null ? "All of time" : formatDate(calendar, yearAt(calendar, at));
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <input type="range" aria-label="Year" aria-valuetext={words} min={years[0]} max={years[1]} step={1} value={at ?? years[1]} onChange={(e) => setAt(Number(e.target.value))} className="h-6 w-menu max-w-full cursor-pointer accent-brass max-md:h-touch" />
      <span className="text-ui-sm tabular-nums text-muted">{words}</span>
      {at !== null && <Button size="sm" look="quiet" onClick={() => setAt(null)}>All of time</Button>}
    </div>
  );
}
