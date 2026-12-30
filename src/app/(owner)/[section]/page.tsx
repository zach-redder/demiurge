import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Opening } from "@/components/shell/opening";
import { sections } from "@/lib/sections";

type Props = { params: Promise<{ section: string }> };
const find = async (params: Props["params"]) => { const { section } = await params; return sections.find((s) => s.slug === section); };

export const generateStaticParams = () => sections.map((s) => ({ section: s.slug }));
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: (await find(params))?.label ?? "Not found" });

export default async function SectionPage({ params }: Props) {
  const section = await find(params);
  if (!section) notFound();
  return (
    <main>
      <Opening title={section.label} icon={section.icon} seed={section.slug.length * 7}><p>{section.about}</p><p className="mt-3 text-ui-sm">{section.next}</p></Opening>
    </main>
  );
}
