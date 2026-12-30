import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import { Shell } from "@/components/shell/shell";
import { PANELS_COOKIE, readPanels } from "@/lib/panels";
import { WorldProvider } from "@/components/world/context";
import { requireOwner } from "@/server/guard";
import { here, relationsHere, typesHere } from "@/server/world/context";
import { listTags, pinned } from "@/server/world/search";
import { getCalendar } from "@/server/world/universe";

async function Gate({ children }: { children: ReactNode }) {
  await requireOwner();
  const { db, universeId } = await here();
  const [types, relations, tags, pins, calendar, jar] = await Promise.all([typesHere(), relationsHere(), listTags(db, universeId), pinned(db, universeId), getCalendar(db, universeId), cookies()]);
  return (
    <WorldProvider types={types} relations={relations} tags={tags.map((t) => t.name)} pinned={pins} calendar={calendar}>
      <Shell panels={readPanels(jar.get(PANELS_COOKIE)?.value)}>{children}</Shell>
    </WorldProvider>
  );
}

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div role="status" aria-label="Loading" className="min-h-dvh" />}><Gate>{children}</Gate></Suspense>;
}
