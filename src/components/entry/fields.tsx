"use client";

import { EyeSlashIcon, FlagIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { usePresenting } from "@/components/world/presenting";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/inputs";
import { Select } from "@/components/ui/pickers";
import { Picture } from "@/components/ui/picture";
import { WhenInput } from "@/components/world/date-input";
import { EntryLink } from "@/components/world/entry-link";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import type { Brief, EntryType } from "@/components/world/context";
import { formatWhen, isWhen } from "@/lib/release";
import { isLinkKind } from "@/lib/world";
import { QuietInput, QuietText } from "./quiet";

type FieldDef = EntryType["fields"][number];
export type Linked = { id: string; title: string; brief?: Brief };
export type Value = string | number | boolean | null;

const NONE = "none";
export function LinkField({ field, value, onChange, self }: { field: FieldDef; value: Linked[]; onChange: (v: Linked[]) => void; self: string }) {
  const [open, setOpen] = useState(false), one = field.kind === "link", limit = field.options.typeIds?.length ? { type: field.options.typeIds } : {};
  return (
    <div className="grid grid-cols-1 justify-items-start gap-1">
      {value.map((v) => (
        <span key={v.id} className="group flex max-w-full items-center gap-1">
          {v.brief ? <EntryLink entry={v.brief} /> : <span className="truncate">{v.title}</span>}
          <button type="button" data-edits aria-label={`Remove ${v.title}`} onClick={() => onChange(value.filter((x) => x.id !== v.id))} className="grid size-6 shrink-0 place-items-center rounded-control text-faint opacity-0 transition hover:text-text focus-visible:opacity-100 group-hover:opacity-100 max-md:size-touch max-md:opacity-100"><XIcon aria-hidden className="size-3" /></button>
        </span>
      ))}
      {(!one || !value.length) && <button type="button" data-edits onClick={() => setOpen(true)} aria-label={value.length ? `Add to ${field.label}` : `Choose ${field.label}`} className="flex h-6 items-center gap-1 rounded-control text-faint transition-colors hover:text-text max-md:h-touch"><PlusIcon aria-hidden className="size-3" />{value.length ? "Add" : "Choose"}</button>}
      <PagePicker open={open} onOpenChange={setOpen} title={field.label} filters={limit} createAs={field.options.typeIds} exclude={[self, ...value.map((v) => v.id)]} onPick={(e) => onChange(one ? [e] : [...value, e])} />
    </div>
  );
}

function PictureField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="grid justify-items-start gap-2">
      {value && <Picture id={value} alt={label} className="max-h-menu rounded-control" />}
      <div className="flex gap-2"><Button size="sm" look="quiet" onClick={() => setOpen(true)}>{value ? "Change" : "Add a picture"}</Button>{value && <Button size="sm" look="quiet" onClick={() => onChange(null)}>Remove</Button>}</div>
      <MediaPicker open={open} onOpenChange={setOpen} kind="image" onPick={([id]) => onChange(id)} />
    </div>
  );
}

/** A fact as an audience reads it. */
function Told({ field, value }: { field: FieldDef; value: Value }) {
  const text = String(value);
  switch (field.kind) {
    case "boolean": return <p>{value ? "Yes" : "No"}</p>;
    case "image": return <Picture id={text} alt={field.label} className="max-h-menu rounded-control" />;
    case "when": return <p>{isWhen(value) ? formatWhen(text) : text}</p>;
    case "color": return <input type="color" disabled aria-label={field.label} value={text} className="h-8 w-12 rounded-control border bg-raised" />;
    default: return <p className="whitespace-pre-line break-words">{text}</p>;
  }
}

export function FieldValue({ field, value, onChange }: { field: FieldDef; value: Value | undefined; onChange: (v: Value) => void }) {
  const text = value === null || value === undefined ? "" : String(value), label = field.label;
  switch (field.kind) {
    case "long": return <QuietText lines aria-label={label} placeholder="Empty" value={text} onChange={(e) => onChange(e.target.value)} />;
    case "number": return <QuietInput aria-label={label} type="number" step="any" placeholder="Empty" value={text} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))} />;
    case "date": return <QuietInput aria-label={label} type="date" value={text} onChange={(e) => onChange(e.target.value || null)} />;
    case "when": return <WhenInput quiet label={label} value={text || null} onChange={onChange} />;
    case "boolean": return <Switch label={value ? "Yes" : "No"} aria-label={label} checked={Boolean(value)} onCheckedChange={onChange} />;
    case "color": return <div className="flex items-center gap-2"><input type="color" aria-label={label} value={/^#[0-9a-f]{6}$/i.test(text) ? text : `#${"8".repeat(6)}`} onChange={(e) => onChange(e.target.value)} className="h-8 w-12 rounded-control border bg-raised" />{text ? <Button size="sm" look="quiet" onClick={() => onChange(null)}>Clear</Button> : <span className="text-faint">Empty</span>}</div>;
    case "choice": {
      const choices = field.options.choices ?? [];
      return <Select aria-label={label} placeholder="Choose" value={text} onValueChange={(v) => onChange(v === NONE ? null : v)} options={[...(text ? [{ value: NONE, label: "None" }] : []), ...[...new Set([...choices, ...(text ? [text] : [])])].map((c) => ({ value: c, label: c }))]} />;
    }
    case "image": return <PictureField label={label} value={text || null} onChange={onChange} />;
    default: return <QuietInput aria-label={label} placeholder="Empty" value={text} onChange={(e) => onChange(e.target.value)} />;
  }
}

/** The facts of a page, editable where they stand. */
export function Fields({ type, self, values, linked, onValue, onLinks, onFlag, flagged, hide = [] }: {
  type: EntryType; self: string; values: Record<string, unknown>; linked: Record<string, Linked[]>;
  onValue: (id: string, v: Value) => void; onLinks: (id: string, v: Linked[]) => void; onFlag: (field: FieldDef) => void; flagged: Set<string>; /** Facts shown elsewhere on the page */ hide?: string[];
}) {
  const presenting = usePresenting(), filled = (f: FieldDef) => (isLinkKind(f.kind) ? Boolean(linked[f.id]?.length) : values[f.id] !== undefined && values[f.id] !== null && values[f.id] !== "");
  const fields = type.fields.filter((f) => !hide.includes(f.key ?? "") && (!presenting || filled(f)));
  if (!fields.length) return null;
  return (
    <dl aria-label="Facts" className="rounded-card border bg-panel px-4 shadow-lit">
      {fields.map((f) => (
        <div key={f.id} id={`field-${f.id}`} className="group/field grid grid-cols-5 items-start gap-3 border-b py-2 text-ui-sm last:border-b-0">
          <dt className="relative col-span-2 flex items-start gap-1 pt-1 text-muted max-md:pr-6">
            <span className="min-w-0 hyphens-auto break-words">{f.label}</span>
            {f.secret && <EyeSlashIcon aria-label="Secret" className="mt-px size-4 shrink-0 text-faint" />}
            <button type="button" data-edits aria-label={`Flag ${f.label}`} data-accent="ember" onClick={() => onFlag(f)} className={`absolute -right-2 top-0 grid size-6 place-items-center rounded-control bg-panel transition hover:text-text max-md:right-0 focus-visible:opacity-100 group-hover/field:opacity-100 max-md:opacity-100 ${flagged.has(f.id) ? "text-accent" : "text-faint opacity-0"}`}><FlagIcon aria-hidden weight={flagged.has(f.id) ? "fill" : "regular"} className="size-3" /></button>
          </dt>
          <dd className="col-span-3 min-w-0 self-center">
            {isLinkKind(f.kind) ? <LinkField field={f} self={self} value={linked[f.id] ?? []} onChange={(v) => onLinks(f.id, v)} /> : presenting ? <Told field={f} value={values[f.id] as Value} /> : <FieldValue field={f} value={values[f.id] as Value | undefined} onChange={(v) => onValue(f.id, v)} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}
