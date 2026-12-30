import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { toParams } from "@/lib/api";
import type { ViewFilters } from "@/lib/world";
import { here } from "@/server/world/context";
import { briefs } from "@/server/world/entries";
import { filtersFrom } from "@/server/world/schemas";
import { PAGE, searchEntries } from "@/server/world/search";
import { Cards, NewButtons } from "./cards";
import { FilterBar } from "./filter-bar";

export type Search = Promise<Record<string, string | string[] | undefined>>;
const MOST = 200;

/** A filterable list of pages, for a section or the whole world. */
export async function Listing({ params, section, about, path, autoFocus }: { params: Search; section?: string; about?: string; path: string; autoFocus?: boolean }) {
  const raw = await params, filters: ViewFilters = { ...filtersFrom(raw), section: section ?? filtersFrom(raw).section }, show = Math.min(MOST, Math.max(PAGE, Number(raw.show) || PAGE));
  const { db, universeId } = await here(), [{ items, total }, [linksTo]] = await Promise.all([searchEntries(db, universeId, { ...filters, limit: show }), briefs(db, filters.linksTo ? [filters.linksTo] : [])]);
  const filtered = Boolean(filters.q || filters.type || filters.tag || filters.canon || filters.linksTo);
  if (!total && !filtered && section) return <EmptyState icon="feather" title="Nothing here yet" action={<NewButtons section={section} />}>{about}</EmptyState>;
  return (
    <div className="grid gap-6">
      <FilterBar filters={filters} section={section} linksTo={linksTo} autoFocus={autoFocus} />
      <p role="status" className="text-ui-sm text-muted">{total === 0 ? "Nothing matches. Try fewer filters or another word." : total === 1 ? "1 page" : `${total.toLocaleString("en")} pages`}</p>
      <h2 className="sr-only">Pages</h2>
      <Cards items={items} />
      {total > items.length && (show < MOST
        ? <Button asChild className="justify-self-center"><Link scroll={false} href={`${path}?${toParams({ ...filters, section: section ? undefined : filters.section })}&show=${show + PAGE}`}>Show more</Link></Button>
        : <p className="text-center text-ui-sm text-muted">These are the first {MOST}. Search or filter to find the rest.</p>)}
    </div>
  );
}
