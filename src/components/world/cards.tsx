"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EntryCard } from "@/components/ui/entry";
import { standsAlone } from "@/lib/work";
import type { Hit } from "@/server/world/search";
import { useShell, useWorld, type Brief } from "./context";

const marked = (excerpt: string): ReactNode => excerpt.split(/[⟦⟧]/).map((t, i) => (i % 2 ? <mark key={i} className="bg-transparent font-medium text-brass">{t}</mark> : t));

export function Cards({ items }: { items: (Brief | Hit)[] }) {
  const { lookOf } = useWorld();
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {items.map((e) => (
        <li key={e.id} className="grid content-start gap-2">
          <EntryCard href={`/e/${e.id}`} title={e.title || "Untitled"} type={lookOf(e)} summary={e.summary} canon={e.canon} />
          {"excerpt" in e && e.excerpt && <p className="px-4 text-ui-xs text-muted">{marked(e.excerpt)}</p>}
        </li>
      ))}
    </ul>
  );
}
/** One button for each kind of page that belongs here. */
export function NewButtons({ section }: { section: string }) {
  const { types } = useWorld(), { newPage } = useShell(), mine = types.filter((t) => t.section === section && standsAlone(t) && t.key !== "inbox");
  const [first] = mine;
  if (!first) return null;
  return <Button data-edits look="primary" className="font-ui" onClick={() => newPage({ typeId: first.id })}><PlusIcon aria-hidden className="size-4" />{mine.length === 1 ? `New ${first.name.toLowerCase()}` : "New page"}</Button>;
}
