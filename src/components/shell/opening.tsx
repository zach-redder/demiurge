import type { ReactNode } from "react";
import { Sky } from "@/components/ui/atmosphere";
import { Icon } from "@/components/ui/icon";

/** The top of a place: its name under its own patch of sky. */
export const Opening = ({ title, icon, seed, children }: { title: string; icon?: string; seed: number; children: ReactNode }) => (
  <header className="relative isolate overflow-hidden px-4 pb-16 pt-24 md:px-12">
    <Sky seed={seed} count={180} />
    {icon && <Icon name={icon} className="mb-4 size-8 text-brass" />}
    <h1 className="font-display text-display-sm font-semibold md:text-display">{title}</h1>
    <div className="mt-3 max-w-measure text-pretty font-reading text-prose text-muted">{children}</div>
  </header>
);
