import { after } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { Opening } from "@/components/shell/opening";
import { EngravedRule } from "@/components/ui/atmosphere";
import { Icon } from "@/components/ui/icon";
import { StoryNews } from "@/components/story/news";
import { Cards } from "@/components/world/cards";
import { Continue } from "@/components/world/continue";
import { Strangers } from "@/components/world/strangers";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { sections } from "@/lib/sections";
import { deleteFile, usesBlob } from "@/server/storage";
import { backupWarning } from "@/server/world/backup";
import { here } from "@/server/world/context";
import { briefs, purge, TRASH_DAYS } from "@/server/world/entries";
import { homeData } from "@/server/world/home";
import { strangers } from "@/server/world/names";
import { storyNews } from "@/server/world/insights";

const Heading = ({ children }: { children: string }) => <h2 className="mb-4 font-display text-section font-semibold">{children}</h2>;
const Count = ({ href, icon, n, one, many }: { href: string; icon: string; n: number; one: string; many: string }) => (
  <Link href={href} className="flex items-center gap-3 rounded-card border bg-panel px-4 py-3 text-ui-sm shadow-lit transition hover:border-accent-line hover:bg-raised"><Icon name={icon} className="size-icon text-brass" />{n === 1 ? one : many.replace("#", n.toLocaleString("en"))}</Link>
);

async function World() {
  const { db, universeId, presenting } = await here(), [home, story, pair, late] = await Promise.all([homeData(db, universeId, !presenting), storyNews(db, universeId), presenting ? null : strangers(db, universeId, new Date().toISOString().slice(0, 10)), presenting || !usesBlob() ? false : backupWarning(db)]), rediscover = await briefs(db, home.rediscover ? [home.rediscover] : []);
  if (!presenting) after(async () => { await Promise.allSettled((await purge(db, { olderThanDays: TRASH_DAYS })).map(deleteFile)); });
  return (
    <div className="grid gap-12">
      {home.resume && <Continue from={home.resume} />}
      {late && <p data-accent="ember" className="rounded-card border border-accent-line bg-accent-soft px-4 py-3 text-ui-sm">Your world hasn’t been backed up for a few days. <Link href="/settings?tab=backups" className="underline underline-offset-2">See your backups</Link></p>}
      {(home.inbox > 0 || home.flags > 0) && <div className="flex flex-wrap gap-3">
        {home.inbox > 0 && <Count href="/inbox" icon="tray" n={home.inbox} one="1 idea to sort" many="# ideas to sort" />}
        {home.flags > 0 && <Count href="/flags" icon="flag" n={home.flags} one="1 open flag" many="# open flags" />}
      </div>}
      <StoryNews news={story} />
      {home.recent.length > 0 && <section><Heading>Recently edited</Heading><Cards items={home.recent} /></section>}
      {rediscover.length > 0 && <section><Heading>Remember this?</Heading><Cards items={rediscover} place="rediscover" /></section>}
      {pair && <section><Heading>Two pages that have never met</Heading><Strangers key={pair.map((p) => p.id).join()} first={pair} /></section>}
      <section>
        <Heading>{home.recent.length ? "Everywhere else" : "Where to begin"}</Heading>
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sections.map((s) => (
            <li key={s.slug}>
              <Link href={`/${s.slug}`} className="flex h-full gap-3 rounded-card border bg-panel p-4 shadow-lit transition hover:border-accent-line hover:bg-raised hover:shadow-glow active:translate-y-px">
                <Icon name={s.icon} className="size-icon shrink-0 text-brass" />
                <span><span className="block font-display text-section font-semibold">{s.label}</span><span className="mt-1 block text-ui-sm text-muted">{s.about}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function HomePage() {
  return (
    <main>
      <Opening title="Home" seed={11}>Pick up where you left off, or catch something new.</Opening>
      <div className="max-w-page px-4 pb-24 md:px-12"><EngravedRule /><div className="mt-8"><Suspense fallback={<PageSkeleton />}><World /></Suspense></div></div>
    </main>
  );
}
