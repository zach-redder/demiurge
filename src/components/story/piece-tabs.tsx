"use client";

import { Tabs } from "radix-ui";
import type { ReactNode } from "react";

const tab = "-mb-px h-control shrink-0 border-b-2 border-transparent px-3 text-ui-sm text-muted transition-colors hover:text-text max-md:h-touch data-[state=active]:border-brass data-[state=active]:text-text";
/** The work, its place in the saga, and the business of making it. The work stays mounted, so switching never interrupts a save. */
export function PieceTabs({ on, place, production, children }: { on: boolean; place: ReactNode; production: ReactNode; children: ReactNode }) {
  return (
    <Tabs.Root defaultValue="work">
      {on && <Tabs.List aria-label="Parts of this piece" className="mb-6 flex overflow-x-auto border-b"><Tabs.Trigger value="work" className={tab}>The work</Tabs.Trigger><Tabs.Trigger value="place" className={tab}>In the saga</Tabs.Trigger><Tabs.Trigger value="production" className={tab}>Production</Tabs.Trigger></Tabs.List>}
      <Tabs.Content value="work" forceMount {...(on ? {} : { role: undefined, tabIndex: undefined, "aria-labelledby": undefined })} className={on ? "data-[state=inactive]:hidden" : undefined}>{children}</Tabs.Content>
      {on && <><Tabs.Content value="place">{place}</Tabs.Content><Tabs.Content value="production">{production}</Tabs.Content></>}
    </Tabs.Root>
  );
}
