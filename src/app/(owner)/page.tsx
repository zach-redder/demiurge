import Link from "next/link";
import { Opening } from "@/components/shell/opening";
import { EngravedRule } from "@/components/ui/atmosphere";
import { Icon } from "@/components/ui/icon";
import { sections } from "@/lib/sections";

export default function HomePage() {
  return (
    <main>
      <Opening title="Home" seed={11}>Your universe starts empty. These are the places it will fill.</Opening>
      <div className="px-4 pb-24 md:px-12">
        <EngravedRule />
        <ul className="mt-8 grid max-w-page gap-4 md:grid-cols-2 xl:grid-cols-3">
          {sections.map((s) => (
            <li key={s.slug}>
              <Link href={`/${s.slug}`} className="flex h-full gap-3 rounded-card border bg-panel p-4 shadow-lit transition hover:border-accent-line hover:bg-raised hover:shadow-glow active:translate-y-px">
                <Icon name={s.icon} className="size-icon shrink-0 text-brass" />
                <span><span className="block font-display text-section font-semibold">{s.label}</span><span className="mt-1 block text-ui-sm text-muted">{s.about}</span></span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
