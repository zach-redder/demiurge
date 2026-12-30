"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { CaretDownIcon, CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { Command } from "cmdk";
import { Popover as RPopover, Select as RSelect } from "radix-ui";
import { cx } from "./cx";
import { controlClass } from "./inputs";
import { floating } from "./overlays";

type Option = { value: string; label: string };
type Choice = Option & { /** Drawn in place of the plain label */ look?: ReactNode };
const option =
  "flex min-h-8 items-center gap-2 rounded-control px-2 text-ui-sm outline-none max-md:min-h-touch data-[highlighted]:bg-raised data-[selected=true]:bg-raised";

export function Select({ options, placeholder, id, ...p }: ComponentProps<typeof RSelect.Root> & {
  options: Choice[]; placeholder?: string; id?: string; "aria-label"?: string; "aria-describedby"?: string; "aria-invalid"?: boolean;
}) {
  const { "aria-label": label, "aria-describedby": describedby, "aria-invalid": invalid, ...root } = p;
  return (
    <RSelect.Root {...root}>
      <RSelect.Trigger
        id={id} aria-label={label} aria-describedby={describedby} aria-invalid={invalid}
        className={cx(controlClass, "flex h-control items-center justify-between gap-2 text-left max-md:h-touch data-[placeholder]:text-faint")}
      >
        <RSelect.Value placeholder={placeholder} />
        <RSelect.Icon><CaretDownIcon aria-hidden className="size-4 text-muted" /></RSelect.Icon>
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content position="popper" sideOffset={4} className={cx(floating, "max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) min-w-menu")}>
          <RSelect.Viewport className="p-1">
            {options.map((o) => (
              <RSelect.Item key={o.value} value={o.value} className={option}>
                <RSelect.ItemText>{o.look ?? o.label}</RSelect.ItemText>
                <RSelect.ItemIndicator className="ml-auto"><CheckIcon aria-hidden className="size-4 text-brass" /></RSelect.ItemIndicator>
              </RSelect.Item>
            ))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

export function Combobox({ options, value, onChange, placeholder, empty, label, ...control }: {
  options: Option[]; value: string; onChange: (v: string) => void; placeholder: string; empty: string; label: string;
  id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const chosen = options.find((o) => o.value === value);
  return (
    <RPopover.Root modal open={open} onOpenChange={setOpen}>
      <RPopover.Trigger
        {...control}
        className={cx(controlClass, "flex h-control items-center justify-between gap-2 text-left max-md:h-touch", !chosen && "text-faint")}
      >
        {chosen?.label ?? placeholder}
        <CaretDownIcon aria-hidden className="size-4 text-muted" />
      </RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content aria-label={label} sideOffset={4} align="start" className={cx(floating, "w-(--radix-popover-trigger-width) min-w-menu p-1")}>
          <Command label={label}>
            <Command.Input placeholder="Search" className="mb-1 h-control w-full border-b px-2 text-ui outline-none" />
            <Command.List className="max-h-list overflow-y-auto">
              <Command.Empty className="p-3 text-ui-sm text-muted">{empty}</Command.Empty>
              {options.map((o) => (
                <Command.Item key={o.value} value={o.label} className={option} onSelect={() => { onChange(o.value); setOpen(false); }}>
                  <span className="grow">{o.label}</span>
                  {o.value === value && <CheckIcon aria-hidden className="size-4 text-brass" />}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}
