"use client";

import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FlagKindLabel } from "@/components/entry/flags";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { messageOf } from "@/lib/api";
import { sections } from "@/lib/sections";
import { flagKinds } from "@/lib/world";
import { clearFlag } from "@/server/actions/entries";
import type { listFlags } from "@/server/world/flags";

export function FlagsBoard({ flags, kind, section }: { flags: Awaited<ReturnType<typeof listFlags>>; kind?: string; section?: string }) {
  const router = useRouter(), path = usePathname(), toast = useToast();
  const go = (next: { kind?: string; section?: string }) => router.replace(`${path}?${new URLSearchParams(Object.entries({ kind, section, ...next }).flatMap(([k, v]) => (v ? [[k, v]] : [])))}`, { scroll: false });
  if (!flags.length && !kind && !section) return <EmptyState icon="flag" title="No open flags">Select any words on a page and press the flag to mark them: needs work, an open question, facts to check, or an idea. Facts and whole pages can be flagged too.</EmptyState>;
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        <div className="w-menu"><Select aria-label="Kind" value={kind ?? "any"} onValueChange={(v) => go({ kind: v === "any" ? "" : v })} options={[{ value: "any", label: "Any kind" }, ...Object.entries(flagKinds).map(([value, label]) => ({ value, label }))]} /></div>
        <div className="w-menu"><Select aria-label="Section" value={section ?? "any"} onValueChange={(v) => go({ section: v === "any" ? "" : v })} options={[{ value: "any", label: "Any section" }, ...sections.filter((s) => s.lists).map((s) => ({ value: s.slug, label: s.label }))]} /></div>
      </div>
      <p role="status" className="text-ui-sm text-muted">{flags.length === 0 ? "No open flags match." : flags.length === 1 ? "1 open flag" : `${flags.length} open flags`}</p>
      <ul className="grid gap-3">
        {flags.map(({ flag, entry, type, field }) => (
          <li key={flag.id} className="flex items-start gap-4 rounded-card border bg-panel p-4 shadow-lit">
            <Link href={flag.place === "map" ? `/map?e=${entry.id}` : `/e/${entry.id}#flag-${flag.id}`} className="group min-w-0 grow rounded-control">
              <FlagKindLabel kind={flag.kind} />
              <span className="mt-1 block font-reading text-ui transition-colors group-hover:text-brass">{flag.place === "text" ? `“${flag.quote}”` : flag.place === "field" ? field ?? "A removed field" : flag.place === "map" ? "On the map" : "The whole page"}</span>
              {flag.note && <span className="mt-1 block text-ui-sm text-muted">{flag.note}</span>}
              <span className="mt-2 block text-ui-xs text-faint">{type}: {entry.title || "Untitled"}</span>
            </Link>
            <Button size="sm" look="quiet" onClick={() => void clearFlag(flag.id).catch((e) => toast({ title: "That flag wasn’t resolved", description: messageOf(e), error: true }))}><CheckIcon aria-hidden className="size-4" />Resolve</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
