"use client";

import { useWorld } from "@/components/world/context";
import { formatDate, startOf, type Times, type WorldDate } from "@/lib/calendar";
import type { EntryLink } from "@/server/world/entries";
import { timeWords } from "./times";

/** Everything dated on this page: its own life, its changes, and when its connections held. */
export function EntryTimeline({ times, links, typeKey }: { times: Times; links: EntryLink[]; typeKey?: string }) {
  const { calendar } = useWorld(), [begins, ends] = timeWords(typeKey);
  const rows: { at: WorldDate; text: string }[] = [
    ...(times.from ? [{ at: times.from, text: begins }] : []), ...(times.to ? [{ at: times.to, text: ends }] : []), ...(times.states ?? []).map((s) => ({ at: s.at, text: s.label })),
    ...links.flatMap((l) => [...(l.starts ? [{ at: l.starts, text: `${l.relation} ${l.entry.title}` }] : []), ...(l.ends ? [{ at: l.ends, text: `No longer ${l.relation} ${l.entry.title}` }] : [])]),
  ].sort((a, b) => (startOf(calendar, a.at) ?? Infinity) - (startOf(calendar, b.at) ?? Infinity));
  if (!rows.length) return <p className="text-ui-sm text-muted">Nothing here has a date in the world yet.</p>;
  return <ol className="grid gap-4 border-l pl-4 text-ui-sm">{rows.map((r, i) => <li key={i}><span className="block text-ui-xs text-muted">{formatDate(calendar, r.at)}</span><span className="first-letter:uppercase">{r.text}</span></li>)}</ol>;
}
