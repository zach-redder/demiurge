"use client";

import { DotsThreeIcon, PushPinIcon, PushPinSlashIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { IconButton } from "@/components/ui/button";
import { Menu } from "@/components/ui/overlays";
import { useToast } from "@/components/ui/toast";
import { messageOf, toParams } from "@/lib/api";
import { pinView, removeView } from "@/server/actions/entries";
import type { SavedView } from "@/server/world/search";

export function SavedViews({ views }: { views: SavedView[] }) {
  const toast = useToast(), run = (p: Promise<unknown>) => void p.catch((e) => toast({ title: "That didn’t work", description: messageOf(e), error: true }));
  if (!views.length) return null;
  return (
    <section aria-labelledby="views">
      <h2 id="views" className="text-ui-sm font-medium text-muted">Saved views</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {views.map((v) => (
          <li key={v.id} className="flex items-center rounded-card border bg-panel shadow-lit">
            <Link href={`/search?${toParams(v.filters)}`} className="rounded-control px-4 py-2 text-ui-sm transition-colors hover:text-brass">{v.name}</Link>
            <Menu align="end" trigger={<IconButton label={`Options for ${v.name}`}><DotsThreeIcon weight="bold" /></IconButton>} list={[
              { label: v.pinnedAt ? "Unpin" : "Pin to the sidebar", icon: v.pinnedAt ? <PushPinSlashIcon /> : <PushPinIcon />, onSelect: () => run(pinView(v.id, !v.pinnedAt)) },
              { label: "Remove", icon: <TrashIcon />, danger: true, onSelect: () => run(removeView(v.id)) },
            ]} />
          </li>
        ))}
      </ul>
    </section>
  );
}
