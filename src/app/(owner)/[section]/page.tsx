import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Opening } from "@/components/shell/opening";
import { Icon } from "@/components/ui/icon";
import { NewButtons } from "@/components/world/cards";
import { Listing, type Search } from "@/components/world/listing";
import { PageSkeleton } from "@/components/world/page-skeleton";
import { sections, tools } from "@/lib/sections";

type Props = { params: Promise<{ section: string }>; searchParams: Search };
const find = async (params: Props["params"]) => { const { section } = await params; return sections.find((s) => s.slug === section); };

export const generateStaticParams = () => sections.filter((s) => !["timeline", "map"].includes(s.slug)).map((s) => ({ section: s.slug }));
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: (await find(params))?.label ?? "Not found" });

const Tools = () => (
  <ul className="mb-12 grid max-w-page gap-4 md:grid-cols-2 xl:grid-cols-3">
    {tools.map((t) => <li key={t.href}><Link href={t.href} className="flex h-full gap-3 rounded-card border bg-panel p-4 shadow-lit transition hover:border-accent-line hover:bg-raised hover:shadow-glow active:translate-y-px"><Icon name={t.icon} className="size-icon shrink-0 text-brass" /><span><span className="block font-display text-section font-semibold">{t.label}</span><span className="mt-1 block text-ui-sm text-muted">{t.about}</span></span></Link></li>)}
  </ul>
);

export default async function SectionPage({ params, searchParams }: Props) {
  const section = await find(params);
  if (!section) notFound();
  return (
    <main>
      <Opening title={section.label} icon={section.icon} seed={section.slug.length * 7}>
        <p>{section.about}</p>
        {section.lists ? <div className="mt-6"><Suspense><NewButtons section={section.slug} /></Suspense></div> : <p className="mt-3 text-ui-sm">{section.next}</p>}
      </Opening>
      {section.lists && <div className="max-w-page px-4 pb-24 md:px-12">
        {section.slug === "workshop" && <Tools />}
        <Suspense fallback={<PageSkeleton />}><Listing params={searchParams} section={section.slug} about={section.about} path={`/${section.slug}`} /></Suspense>
      </div>}
    </main>
  );
}
