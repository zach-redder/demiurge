"use client";

import type { ComponentProps, ReactNode } from "react";
import { XIcon } from "@phosphor-icons/react/dist/ssr";
import {
  AlertDialog, ContextMenu as RContext, Dialog as RDialog, DropdownMenu, HoverCard, Popover as RPopover, Tooltip as RTooltip,
} from "radix-ui";
import { Button, IconButton, Kbd } from "./button";
import { cx } from "./cx";
import { returnFocus } from "./return-focus";

/** Menus and lists sit above dialogs, because they are often opened from inside one. */
export const floating =
  "z-60 rounded-card border border-line bg-overlay shadow-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in";
const scrim = "fixed inset-0 z-40 bg-scrim data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in";
export const dialogBox =
  "fixed inset-x-4 top-24 z-50 mx-auto max-h-3/4 max-w-dialog overflow-y-auto rounded-dialog border border-line bg-overlay shadow-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-rise-in";

type Controlled = { open?: boolean; onOpenChange?: (open: boolean) => void };

export function Dialog({ trigger, title, description, children, footer, ...state }: Controlled & {
  trigger?: ReactNode; title: string; description?: string; children?: ReactNode; footer?: ReactNode;
}) {
  return (
    <RDialog.Root {...state}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className={scrim} />
        <RDialog.Content {...returnFocus} className={cx(dialogBox, "p-6")} {...(description ? {} : { "aria-describedby": undefined })}>
          <RDialog.Title className="pr-12 font-reading text-title-sm font-semibold">{title}</RDialog.Title>
          {description && <RDialog.Description className="mt-2 text-ui-sm text-muted">{description}</RDialog.Description>}
          {children && <div className="mt-6">{children}</div>}
          {footer && <div className="mt-6 flex flex-wrap justify-end gap-3">{footer}</div>}
          {/* Last, so opening a dialog focuses its first field */}
          <RDialog.Close asChild><IconButton label="Close" className="absolute right-4 top-4"><XIcon /></IconButton></RDialog.Close>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
export const DialogClose = RDialog.Close;

export function Confirm({ trigger, title, description, action, onConfirm, ...state }: Controlled & {
  trigger?: ReactNode; title: string; description: string; action: string; onConfirm: () => void;
}) {
  return (
    <AlertDialog.Root {...state}>
      {trigger && <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>}
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={scrim} />
        <AlertDialog.Content {...returnFocus} className={cx(dialogBox, "p-6")}>
          <AlertDialog.Title className="font-reading text-title-sm font-semibold">{title}</AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-ui-sm text-muted">{description}</AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel asChild><Button look="quiet">Cancel</Button></AlertDialog.Cancel>
            <AlertDialog.Action asChild><Button look="danger" onClick={onConfirm}>{action}</Button></AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function Drawer({ side, title, trigger, children, ...state }: Controlled & {
  side: "left" | "right"; title: string; trigger?: ReactNode; children: ReactNode;
}) {
  return (
    <RDialog.Root {...state}>
      {trigger && <RDialog.Trigger asChild>{trigger}</RDialog.Trigger>}
      <RDialog.Portal>
        <RDialog.Overlay className={scrim} />
        <RDialog.Content
          {...returnFocus}
          aria-describedby={undefined}
          className={cx(
            "fixed inset-y-0 z-50 flex w-5/6 max-w-aside flex-col overflow-y-auto bg-panel shadow-overlay",
            side === "left"
              ? "left-0 border-r data-[state=closed]:animate-left-out data-[state=open]:animate-left-in"
              : "right-0 border-l data-[state=closed]:animate-right-out data-[state=open]:animate-right-in",
          )}
        >
          <div className="flex shrink-0 items-center justify-between py-2 pl-4 pr-2">
            <RDialog.Title className="font-display text-section font-semibold">{title}</RDialog.Title>
            <RDialog.Close asChild><IconButton label="Close"><XIcon /></IconButton></RDialog.Close>
          </div>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export type MenuItem =
  | { label: string; icon?: ReactNode; keys?: string; danger?: boolean; disabled?: boolean; onSelect?: () => void }
  | "divider";
const itemClass =
  "flex min-h-8 items-center gap-3 rounded-control px-2 text-ui-sm text-text outline-none max-md:min-h-touch data-[disabled]:opacity-50 data-[highlighted]:bg-raised data-[danger]:text-danger [&_svg]:size-4 [&_svg]:text-muted";

function items(list: MenuItem[], Item: typeof DropdownMenu.Item | typeof RContext.Item, Line: typeof DropdownMenu.Separator | typeof RContext.Separator) {
  return list.map((m, i) =>
    m === "divider" ? (
      <Line key={i} className="my-1 h-px bg-line" />
    ) : (
      <Item key={m.label} disabled={m.disabled} onSelect={m.onSelect} data-danger={m.danger || undefined} className={itemClass}>
        {m.icon}
        <span className="grow">{m.label}</span>
        {m.keys && <span className="text-ui-xs text-faint">{m.keys}</span>}
      </Item>
    ),
  );
}

export const Menu = ({ trigger, list, align = "start" }: { trigger: ReactNode; list: MenuItem[]; align?: "start" | "end" }) => (
  <DropdownMenu.Root>
    <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
    <DropdownMenu.Portal>
      <DropdownMenu.Content sideOffset={4} align={align} collisionPadding={8} className={cx(floating, "min-w-menu p-1")}>
        {items(list, DropdownMenu.Item, DropdownMenu.Separator)}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  </DropdownMenu.Root>
);

export const ContextMenu = ({ children, list }: { children: ReactNode; list: MenuItem[] }) => (
  <RContext.Root>
    <RContext.Trigger asChild>{children}</RContext.Trigger>
    <RContext.Portal>
      <RContext.Content collisionPadding={8} className={cx(floating, "min-w-menu p-1")}>
        {items(list, RContext.Item, RContext.Separator)}
      </RContext.Content>
    </RContext.Portal>
  </RContext.Root>
);

export const Popover = ({ trigger, children, className, ...p }: { trigger: ReactNode } & ComponentProps<typeof RPopover.Content>) => (
  <RPopover.Root>
    <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
    <RPopover.Portal>
      <RPopover.Content sideOffset={4} align="start" collisionPadding={8} className={cx(floating, "w-list p-4", className)} {...p}>
        {children}
      </RPopover.Content>
    </RPopover.Portal>
  </RPopover.Root>
);

export const TooltipProvider = ({ children }: { children: ReactNode }) => (
  <RTooltip.Provider delayDuration={400}>{children}</RTooltip.Provider>
);
export const Tooltip = ({ children, label, keys, side }: { children: ReactNode; label: string; keys?: string; side?: "top" | "right" | "bottom" }) => (
  <RTooltip.Root>
    <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
    <RTooltip.Portal>
      <RTooltip.Content side={side} sideOffset={8} collisionPadding={8} className="z-50 flex animate-fade-in items-center gap-2 rounded-control border border-line bg-overlay px-2 py-1 text-ui-xs shadow-overlay">
        {label}
        {keys && <Kbd>{keys}</Kbd>}
      </RTooltip.Content>
    </RTooltip.Portal>
  </RTooltip.Root>
);

export const HoverPreview = ({ children, preview }: { children: ReactNode; preview: ReactNode }) => (
  <HoverCard.Root openDelay={300} closeDelay={150}>
    <HoverCard.Trigger asChild>{children}</HoverCard.Trigger>
    <HoverCard.Portal>
      <HoverCard.Content sideOffset={8} align="start" collisionPadding={8} className={cx(floating, "w-list p-4 font-ui")}>{preview}</HoverCard.Content>
    </HoverCard.Portal>
  </HoverCard.Root>
);
