import type { Metadata } from "next";
import { Suspense } from "react";
import { Opening } from "@/components/shell/opening";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { InboxList } from "@/components/world/inbox-list";
import { assetsIn } from "@/lib/doc";
import { here, notForAnAudience } from "@/server/world/context";
import { tagsOf } from "@/server/world/entries";
import { inboxNotes } from "@/server/world/home";

export const metadata: Metadata = { title: "Inbox" };

async function Notes() {
  await notForAnAudience();
  const { db, universeId } = await here(), notes = await inboxNotes(db, universeId), tags = await tagsOf(db, notes.map((n) => n.id));
  return <InboxList notes={notes.map(({ body, ...n }) => ({ ...n, pictures: [...assetsIn(body)], tags: tags.filter((t) => t.entryId === n.id).map((t) => t.name) }))} />;
}
export default function InboxPage() {
  return (
    <main>
      <Opening title="Inbox" icon="tray" seed={5}>Ideas you catch in a hurry wait here until you sort them.</Opening>
      <div className="max-w-page px-4 pb-24 md:px-12"><Suspense fallback={<PageSkeleton />}><Notes /></Suspense></div>
    </main>
  );
}
