"use client";

import { Command } from "cmdk";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr";
import { Dialog as RDialog } from "radix-ui";
import { useState, type ReactNode } from "react";
import { Kbd } from "./button";
import { cx } from "./cx";
import { Icon } from "./icon";
import { dialogBox } from "./overlays";
import { returnFocus } from "./return-focus";

export type PaletteAction = { group: string; label: string; icon: string; keys?: string; words?: string[]; onlyWhenTyped?: boolean; run: () => void };
export type PaletteResult = { id: string; node: ReactNode; run: () => void };

/** How well a command answers what was typed: 2 when its name starts with it, 1 when every word appears, 0 when it doesn't. */
export function rank(a: Pick<PaletteAction, "label" | "words">, q: string) {
  const typed = q.trim().toLowerCase(), all = [a.label, ...(a.words ?? [])].join(" ").toLowerCase().split(/\s+/);
  return a.label.toLowerCase().startsWith(typed) ? 2 : typed.split(/\s+/).every((t) => all.some((w) => w.startsWith(t))) ? 1 : 0;
}
const heading = "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-ui-xs [&_[cmdk-group-heading]]:text-faint";
const item = "flex min-h-control items-center gap-3 rounded-control px-2 py-1 text-ui-sm max-md:min-h-touch data-[selected=true]:bg-raised data-[selected=true]:text-text";

export function CommandPalette({ open, onOpenChange, actions, results, note, onQuery }: {
  open: boolean; onOpenChange: (o: boolean) => void; actions: PaletteAction[]; results?: PaletteResult[]; note?: string; onQuery?: (q: string) => void;
}) {
  const [q, setQ] = useState(""), typed = q.trim() !== "";
  const type = (v: string) => { setQ(v); onQuery?.(v); }, toggle = (o: boolean) => { onOpenChange(o); if (!o) type(""); }, pick = (run: () => void) => { toggle(false); run(); };
  const shown = actions.map((a) => ({ a, r: typed ? rank(a, q) : a.onlyWhenTyped ? 0 : 1 })).filter((x) => x.r).sort((x, y) => y.r - x.r);
  // A section or command whose name you're typing comes before pages that merely contain the word.
  const best = typed ? shown.filter((x) => x.r === 2).map((x) => x.a) : [], rest = shown.filter((x) => !typed || x.r < 2).map((x) => x.a);
  const action = (a: PaletteAction) => (
    <Command.Item key={a.label} value={a.label} onSelect={() => pick(a.run)} className={item}>
      <Icon name={a.icon} className="size-icon text-muted" /><span className="grow">{a.label}</span>{a.keys && <Kbd>{a.keys}</Kbd>}
    </Command.Item>
  );
  return (
    <RDialog.Root open={open} onOpenChange={toggle}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <RDialog.Content {...returnFocus} aria-describedby={undefined} className={cx(dialogBox, "max-w-palette overflow-hidden")}>
          <RDialog.Title className="sr-only">Command palette</RDialog.Title>
          <Command label="Command palette" shouldFilter={false} loop>
            <div className="flex items-center gap-3 border-b px-4">
              <MagnifyingGlassIcon aria-hidden className="size-icon text-muted" />
              <Command.Input autoFocus value={q} onValueChange={type} placeholder={results ? "Search your world, or run a command" : "Go to a section or run a command"} className="h-12 grow bg-transparent text-ui outline-none" />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-list overflow-y-auto p-2">
              {best.length > 0 && <Command.Group heading="Commands" className={heading}>{best.map(action)}</Command.Group>}
              {results && results.length > 0 && <Command.Group heading={typed ? "Pages" : "Recent"} className={heading}>{results.map((r) => <Command.Item key={r.id} value={r.id} onSelect={() => pick(r.run)} className={item}>{r.node}</Command.Item>)}</Command.Group>}
              {[...new Set(rest.map((a) => a.group))].map((g) => <Command.Group key={g} heading={g} className={heading}>{rest.filter((a) => a.group === g).map(action)}</Command.Group>)}
              {!shown.length && !results?.length && <p role="status" className="p-4 text-ui-sm text-muted">{note ?? "Nothing matches. Try the name of a section."}</p>}
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
