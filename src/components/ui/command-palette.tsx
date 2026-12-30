"use client";

import { Command } from "cmdk";
import { MagnifyingGlassIcon } from "@phosphor-icons/react/dist/ssr";
import { Dialog as RDialog } from "radix-ui";
import { Kbd } from "./button";
import { cx } from "./cx";
import { Icon } from "./icon";
import { dialogBox } from "./overlays";

export type PaletteAction = { group: string; label: string; icon: string; keys?: string; words?: string[]; run: () => void };

export function CommandPalette({ open, onOpenChange, actions }: { open: boolean; onOpenChange: (o: boolean) => void; actions: PaletteAction[] }) {
  const groups = [...new Set(actions.map((a) => a.group))];
  return (
    <RDialog.Root open={open} onOpenChange={onOpenChange}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <RDialog.Content aria-describedby={undefined} className={cx(dialogBox, "max-w-palette overflow-hidden")}>
          <RDialog.Title className="sr-only">Command palette</RDialog.Title>
          <Command label="Command palette" loop>
            <div className="flex items-center gap-3 border-b px-4">
              <MagnifyingGlassIcon aria-hidden className="size-icon text-muted" />
              <Command.Input autoFocus placeholder="Go to a section or run a command" className="h-12 grow bg-transparent text-ui outline-none" />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-list overflow-y-auto p-2">
              <Command.Empty className="p-4 text-ui-sm text-muted">Nothing matches. Try the name of a section.</Command.Empty>
              {groups.map((g) => (
                <Command.Group key={g} heading={g} className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-ui-xs [&_[cmdk-group-heading]]:text-faint">
                  {actions.filter((a) => a.group === g).map((a) => (
                    <Command.Item
                      key={a.label}
                      value={a.label}
                      keywords={a.words}
                      onSelect={() => { onOpenChange(false); a.run(); }}
                      className="flex h-control items-center gap-3 rounded-control px-2 text-ui-sm max-md:h-touch data-[selected=true]:bg-raised data-[selected=true]:text-text"
                    >
                      <Icon name={a.icon} className="size-icon text-muted" />
                      <span className="grow">{a.label}</span>
                      {a.keys && <Kbd>{a.keys}</Kbd>}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
