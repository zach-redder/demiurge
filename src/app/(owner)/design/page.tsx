import type { Metadata } from "next";
import type { ReactNode } from "react";
import { EngravedRule, Sky } from "@/components/ui/atmosphere";
import { Button } from "@/components/ui/button";
import { Callout, Table } from "@/components/ui/content";
import { Avatar, CanonBadge, EntryCard, EntryTitle, InfoBox, Tag, TypeMark } from "@/components/ui/entry";
import { EmptyState, ErrorState, OfflineBanner, Progress, SaveIndicator, Skeleton } from "@/components/ui/feedback";
import { Breadcrumb, Tabs } from "@/components/ui/nav";
import { sampleById, sampleEntries, sampleTypes } from "@/lib/sample-world";
import { IndexNav } from "./index-nav";
import { Actions, Inputs, Overlays, SidebarSample } from "./live";
import { Orrery } from "@/components/ui/orrery";
import { MotionDemo, Swatches } from "./swatches";
import { spaces } from "@/lib/design-tokens";

export const metadata: Metadata = { title: "Component sheet" };

const sections = [
  ["color", "Color"], ["type", "Type"], ["space", "Space and shape"], ["motion", "Motion"], ["actions", "Actions"], ["inputs", "Inputs"],
  ["overlays", "Overlays"], ["navigation", "Navigation"], ["entries", "Entries"], ["feedback", "Feedback"], ["together", "Together"],
].map(([id, label]) => ({ id, label }));

const Section = ({ id, intro, children }: { id: string; intro: string; children: ReactNode }) => (
  <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 pt-16 lg:first:pt-0">
    <EngravedRule />
    <h2 id={`${id}-title`} className="mt-6 font-display text-display-sm font-semibold">{sections.find((s) => s.id === id)?.label}</h2>
    <p className="mb-8 mt-1 max-w-measure text-ui text-muted">{intro}</p>
    {children}
  </section>
);

const specimens = [
  { face: "Cinzel", size: "40", use: "Names of places, people and things", cls: "font-display text-display-sm md:text-display font-semibold", text: "Harrowmere" },
  { face: "Cinzel", size: "20", use: "Section names", cls: "font-display text-section font-semibold", text: "Peoples and cultures" },
  { face: "Literata", size: "32", use: "Titles too long for capitals", cls: "font-reading text-title-sm md:text-title font-semibold", text: "The Winter the Kilns Went Out" },
  { face: "Literata", size: "18", use: "Reading and writing", cls: "font-reading text-prose", text: "She had been told the ice would sing before it broke. It didn’t." },
  { face: "Inter", size: "16", use: "Interface", cls: "text-ui", text: "Link this entry to another" },
  { face: "Inter", size: "13", use: "Notes and labels", cls: "text-ui-xs text-muted", text: "Edited yesterday by you" },
];

export default function DesignPage() {
  const winter = sampleById("winter"), harrowmere = sampleById("harrowmere");
  return (
    <main className="pb-24">
      <header className="relative isolate">
        <Sky count={220} />
        <div className="mx-auto grid max-w-page items-center gap-8 px-4 py-12 md:px-8 lg:grid-cols-2">
        <div>
          <h1 className="font-display text-display font-semibold md:text-hero">Demiurge</h1>
          <p className="mt-4 max-w-measure font-reading text-title-sm text-muted">The parts this place is made of, set out where you can see how they fit.</p>
        </div>
        <Orrery />
        </div>
      </header>

      <div className="mx-auto grid max-w-page gap-8 px-4 md:px-8 lg:grid-cols-5">
        <IndexNav sections={sections} />
        <div className="min-w-0 lg:col-span-4">
          <Section id="color" intro="Four dark blues for depth and five accents for meaning. Brass always marks the main action or your place."><Swatches /></Section>

          <Section id="type" intro="Cinzel names things, Literata tells stories and Inter runs the controls.">
            <dl>
              {specimens.map((s) => (
                <div key={s.face + s.size} className="grid items-baseline gap-2 border-t py-6 md:grid-cols-4">
                  <dt className="text-ui-sm">{s.face} {s.size}<span className="block text-ui-xs text-muted">{s.use}</span></dt>
                  <dd className={`md:col-span-3 ${s.cls}`}>{s.text}</dd>
                </div>
              ))}
            </dl>
            <div className="prose mt-8">
              <p>The fire in the last kiln went out on a Tuesday, which nobody in Cinderwick would later agree on. Some said it was the Monday. Ilse, who had been holding the lamp, never corrected them.</p>
              <blockquote>A cold kiln is only a room. It’s the town around it that becomes something else.</blockquote>
              <p>By morning there was frost on the inside of the glass, and by noon the herons had left the chimneys, one after another, taking the soot with them.</p>
            </div>
          </Section>

          <Section id="space" intro="Nine steps set every gap. Corners get rounder as things float higher.">
            <div className="flex flex-wrap items-end gap-3">
              {spaces.map((s) => (
                <div key={s} className="grid shrink-0 justify-items-center gap-2">
                  <div className="border border-brass/40 bg-brass/10" style={{ width: `var(--spacing-${s})`, height: `var(--spacing-${s})` }} />
                  <span className="text-ui-xs tabular-nums text-muted">{s * 4}</span>
                </div>
              ))}
            </div>
            <div className="mt-8 grid gap-4 text-ui-sm md:grid-cols-3">
              <div className="rounded-control border border-control bg-raised p-4 shadow-lit">Controls<span className="block text-muted">Radius 4</span></div>
              <div className="rounded-card border bg-panel p-4 shadow-lit">Cards<span className="block text-muted">Radius 8</span></div>
              <div className="rounded-dialog border bg-overlay p-4 shadow-overlay">Dialogs<span className="block text-muted">Radius 12, with a shadow</span></div>
            </div>
          </Section>

          <Section id="motion" intro="Three speeds, all under a third of a second. Nothing bounces, and nothing moves if your system asks for less motion."><MotionDemo /></Section>
          <Section id="actions" intro="Buttons say what they do. Tab moves between them; Enter or Space presses."><Actions /></Section>
          <Section id="inputs" intro="Labels stay visible, help sits below, and errors say how to fix the problem."><Inputs /></Section>
          <Section id="overlays" intro="Everything here opens and closes from the keyboard. Escape always closes the top layer and returns you to where you were."><Overlays /></Section>

          <Section id="navigation" intro="The brass engraving marks your place, in the sidebar and in this page’s index.">
            <div className="grid gap-8 md:grid-cols-2">
              <SidebarSample />
              <div className="grid min-w-0 grid-cols-1 content-start gap-6">
                <Breadcrumb trail={[{ label: "Worlds", href: "#navigation" }, { label: "Harrowmere", href: "#navigation" }, { label: "Cinderwick" }]} />
                <Tabs label="Example tabs" tabs={[
                  { value: "backlinks", label: "Backlinks", content: <p className="text-ui-sm text-muted">Four entries link to Harrowmere.</p> },
                  { value: "outline", label: "Outline", content: <p className="text-ui-sm text-muted">Geography, history, places of note.</p> },
                  { value: "timeline", label: "Timeline", content: <p className="text-ui-sm text-muted">Two dated events.</p> },
                ]} />
              </div>
            </div>
          </Section>

          <Section id="entries" intro="Every thing in the world is an entry. Its type gives it an icon and a color; its status has a shape as well as a color.">
            <div className="grid gap-4 md:grid-cols-2">
              {sampleEntries.map((e) => <EntryCard key={e.id} href="#together" title={e.title} summary={e.summary} canon={e.canon} type={sampleTypes[e.type]} />)}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              {(["Brainstorm", "Draft", "Canon", "Retired"] as const).map((s) => <CanonBadge key={s} status={s} />)}
              <Tag>glassmaking</Tag><Tag>cold</Tag>
              <Avatar name="Ilse Varnholt" /><Avatar name="Orrin Tallow" accent="ember" />
            </div>
            <div className="mt-8">
              <Table label="Sample entries" head={["Title", "Type", "Status"]} rows={sampleEntries.slice(0, 4).map((e) => [e.title, sampleTypes[e.type].name, <CanonBadge key={e.id} status={e.canon} />])} />
            </div>
          </Section>

          <Section id="feedback" intro="Quiet when things work, clear when they don’t.">
            <div className="grid gap-6">
              <div className="flex flex-wrap gap-6"><SaveIndicator state="saved" /><SaveIndicator state="saving" /><SaveIndicator state="offline" /></div>
              <div className="overflow-hidden rounded-card border"><OfflineBanner /></div>
              <div className="grid gap-6 md:grid-cols-2">
                <Progress label="First draft" value={62} />
                <div role="status" aria-label="Loading example" className="flex gap-3"><Skeleton className="size-8" /><div className="grid grow gap-2"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-3 w-full" /></div></div>
              </div>
              <ErrorState title="Harrowmere didn’t load" action={<Button size="sm">Try again</Button>}>The server took too long to answer. Your work is saved.</ErrorState>
              <EmptyState icon="tray" title="Your inbox is clear" action={<Button look="primary">Capture an idea</Button>}>Ideas you capture from anywhere wait here until you sort them into entries.</EmptyState>
            </div>
          </Section>

          <Section id="together" intro="A finished page, to judge the parts by how they sit side by side.">
            <article data-accent={sampleTypes.moon.accent} className="overflow-hidden rounded-dialog border bg-canvas shadow-lit">
              <div className="flex items-center justify-between gap-4 border-b px-4 py-3 md:px-6">
                <Breadcrumb label="Sample entry location" trail={[{ label: "Worlds", href: "#together" }, { label: "Harrowmere" }]} />
                <SaveIndicator state="saved" />
              </div>
              <div className="accent-light px-4 pt-4 md:px-8 md:pt-8">
                <div className="flex items-center gap-4">
                  <TypeMark type={sampleTypes.moon} size="lg" />
                  <EntryTitle as="h3" title={harrowmere.title} type={sampleTypes.moon} size="lg" />
                </div>
                <p className="mt-4 max-w-measure text-pretty font-reading text-prose text-muted">{harrowmere.summary}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3"><CanonBadge status="Canon" />{harrowmere.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>
                <EngravedRule className="mt-8" />
              </div>
              <div className="p-4 md:p-8">
                <div className="grid items-start gap-8 xl:grid-cols-3">
                  <div className="prose xl:col-span-2">
                    <p>From above, Harrowmere looks like a lamp someone forgot to put out. The marsh burns all year beneath its own ice, and the light comes up amber through every crack.</p>
                    <h2>The kiln towns</h2>
                    <p>Each town began as a single kiln with people sleeping against its walls. The walls got thicker. The people stayed.</p>
                    <Callout title="Open question" accent="ember" icon="flag">If the peat burns all year, what was it before it was peat?</Callout>
                  </div>
                  <InfoBox label="About Harrowmere" rows={[
                    { label: "Orbits", value: <a href="#together" className="text-brass hover:underline">Tessaly</a> },
                    { label: "Day", value: "31 hours" },
                    { label: "Climate", value: "Cold, with warm ground" },
                    { label: "Rulers", value: <a href="#together" className="text-brass hover:underline">The Glaziers</a> },
                  ]} />
                </div>
                <h3 className="mt-12 font-display text-section font-semibold">Linked here</h3>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <EntryCard href="#together" {...sampleById("ilse")} type={sampleTypes.character} />
                  <EntryCard href="#together" {...winter} type={sampleTypes.piece} />
                </div>
              </div>
            </article>
          </Section>
        </div>
      </div>
    </main>
  );
}
