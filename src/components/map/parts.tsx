"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui/cx";
import { controlClass, Field } from "@/components/ui/inputs";

const show = (n: number) => String(Math.round(n * 100) / 100);
/** A number that can be half typed. It counts as soon as it makes sense, and tidies itself on leaving. */
export function NumberInput({ value, onChange, min = -10_000, max = 10_000, step = 0.1, label, ...p }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; label?: string; id?: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input type="number" aria-label={label} inputMode="decimal" min={min} max={max} step={step} {...p} value={text ?? show(value)} className={cx(controlClass, "no-spin h-8 px-2 text-ui-sm tabular-nums max-md:h-touch")}
      onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }} onBlur={() => setText(null)} />
  );
}
export const NumberField = ({ label, help, ...p }: { label: string; help?: string } & Omit<Parameters<typeof NumberInput>[0], "label">) => <Field label={label} help={help}>{(c) => <NumberInput {...p} id={c.id} />}</Field>;

const axes = [["Across", 0], ["Up", 1], ["Toward", 2]] as const;
export function PlaceInput({ label, value, onChange }: { label: string; value: [number, number, number]; onChange: (v: [number, number, number]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-ui-sm font-medium">{label}</legend>
      <div className="grid grid-cols-3 gap-2">{axes.map(([name, i]) => <div key={name} className="grid gap-1"><span aria-hidden className="text-ui-xs text-muted">{name}</span><NumberInput label={`${label}: ${name.toLowerCase()}`} step={0.5} value={value[i]} onChange={(n) => onChange(value.map((x, k) => (k === i ? n : x)) as [number, number, number])} /></div>)}</div>
    </fieldset>
  );
}

const swatches = ["brass", "teal", "violet", "ember", "pale", "danger", "faint", "text"] as const;
const names: Record<string, string> = { brass: "Brass", teal: "Teal", violet: "Violet", ember: "Ember", pale: "Pale blue", danger: "Red", faint: "Grey", text: "White" };
const dots: Record<string, string> = { brass: "bg-brass", teal: "bg-teal", violet: "bg-violet", ember: "bg-ember", pale: "bg-pale", danger: "bg-danger", faint: "bg-faint", text: "bg-text" };
/** The accents first, and any color after that. */
export function ColorInput({ label, value, onChange, none }: { label: string; value: string | null; onChange: (c: string | null) => void; /** Offers no color, in these words */ none?: string }) {
  const own = value?.startsWith("#") ? value : null;
  return (
    <fieldset>
      <legend className="mb-2 text-ui-sm font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1">
        {none && <button type="button" aria-pressed={value === null} onClick={() => onChange(null)} className="h-6 rounded-control px-2 text-ui-xs text-muted transition-colors hover:text-text aria-pressed:bg-raised aria-pressed:text-text max-md:h-touch">{none}</button>}
        {swatches.map((c) => <button key={c} type="button" aria-label={names[c]} title={names[c]} aria-pressed={value === c} onClick={() => onChange(c)} className="grid size-6 place-items-center rounded-full border border-transparent transition-colors hover:border-control aria-pressed:border-text max-md:size-touch"><span className={cx("size-4 rounded-full", dots[c])} /></button>)}
        <label className={cx("flex h-6 items-center gap-1 rounded-control px-1 text-ui-xs text-muted hover:text-text max-md:h-touch", own && "bg-raised text-text")}>
          <input type="color" aria-label={`${label}: any color`} value={own ?? "#" + "8cc8ff"} onChange={(e) => onChange(e.target.value)} className="size-4 cursor-pointer appearance-none rounded-full border-0 bg-transparent p-0" />Mix
        </label>
      </div>
    </fieldset>
  );
}

export const Group = ({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) => (
  <details open={open} className="group border-t">
    <summary className="flex h-control cursor-pointer items-center text-ui-sm font-medium transition-colors hover:text-brass max-md:h-touch">{title}</summary>
    <div className="grid gap-4 pb-4">{children}</div>
  </details>
);
export const Range = ({ label, value, onChange, min, max, step = 0.05 }: { label: string; value: number; onChange: (n: number) => void; min: number; max: number; step?: number }) => (
  <Field label={label}>{(c) => <div className="flex items-center gap-3"><input {...c} type="range" min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))} onChange={(e) => onChange(Number(e.target.value))} className="h-6 min-w-0 grow cursor-pointer accent-brass" /><div className="w-16"><NumberInput label={`${label}, typed`} value={value} min={min} step={step} onChange={onChange} /></div></div>}</Field>
);
