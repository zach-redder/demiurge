"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { CheckIcon, MagnifyingGlassIcon, WarningCircleIcon } from "@phosphor-icons/react/dist/ssr";
import { Checkbox as RCheckbox, RadioGroup as RRadio, Switch as RSwitch } from "radix-ui";
import { cx } from "./cx";

export const controlClass =
  "w-full rounded-control border border-control bg-raised px-3 text-ui text-text shadow-well transition hover:border-muted disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger";

export const Input = ({ className, ...p }: ComponentProps<"input">) => (
  <input className={cx(controlClass, "h-control max-md:h-touch", className)} {...p} />
);

export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => (
  <textarea rows={4} className={cx(controlClass, "resize-y py-2", className)} {...p} />
);

export const SearchInput = ({ className, ...p }: ComponentProps<"input">) => (
  <div className="relative">
    <MagnifyingGlassIcon aria-hidden className="pointer-events-none absolute inset-y-0 left-3 my-auto size-4 text-faint" />
    <input type="search" className={cx(controlClass, "h-control pl-8 max-md:h-touch", className)} {...p} />
  </div>
);

type FieldControl = { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean };

export function Field({ label, help, error, children }: {
  label: string; help?: string; error?: string; children: (control: FieldControl) => ReactNode;
}) {
  const id = useId();
  const note = error ?? help;
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className="text-ui-sm font-medium">{label}</label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={`${id}-note`} className={cx("flex items-start gap-1 text-ui-xs", error ? "text-danger" : "text-muted")}>
          {error && <WarningCircleIcon aria-hidden className="mt-px size-4 shrink-0" />}
          {note}
        </p>
      )}
    </div>
  );
}

const row = "flex min-h-8 items-center gap-3 text-ui-sm max-md:min-h-touch";

export function Checkbox({ label, ...p }: ComponentProps<typeof RCheckbox.Root> & { label: string }) {
  const id = useId();
  return (
    <div className={row}>
      <RCheckbox.Root
        id={id}
        className="grid size-icon shrink-0 place-items-center rounded-control border border-control bg-raised text-canvas transition-colors hover:border-muted disabled:opacity-50 data-[state=checked]:border-brass data-[state=checked]:bg-brass"
        {...p}
      >
        <RCheckbox.Indicator><CheckIcon weight="bold" aria-hidden className="size-3" /></RCheckbox.Indicator>
      </RCheckbox.Root>
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

export function RadioGroup({ options, label, ...p }: ComponentProps<typeof RRadio.Root> & {
  label: string; options: { value: string; label: string; disabled?: boolean }[];
}) {
  const id = useId();
  return (
    <RRadio.Root aria-label={label} {...p}>
      {options.map((o) => (
        <div key={o.value} className={row}>
          <RRadio.Item
            id={`${id}-${o.value}`}
            value={o.value}
            disabled={o.disabled}
            className="grid size-icon shrink-0 place-items-center rounded-full border border-control bg-raised transition-colors hover:border-muted disabled:opacity-50 data-[state=checked]:border-brass"
          >
            <RRadio.Indicator className="size-2 rounded-full bg-brass" />
          </RRadio.Item>
          <label htmlFor={`${id}-${o.value}`}>{o.label}</label>
        </div>
      ))}
    </RRadio.Root>
  );
}

export function Switch({ label, ...p }: ComponentProps<typeof RSwitch.Root> & { label: string }) {
  const id = useId();
  return (
    <div className={row}>
      <RSwitch.Root
        id={id}
        className="h-6 w-control shrink-0 rounded-full border border-control bg-raised p-px transition-colors disabled:opacity-50 data-[state=checked]:border-brass data-[state=checked]:bg-brass"
        {...p}
      >
        <RSwitch.Thumb className="block size-icon rounded-full bg-muted transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-canvas" />
      </RSwitch.Root>
      <label htmlFor={id}>{label}</label>
    </div>
  );
}
