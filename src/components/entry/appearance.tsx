"use client";

import { Button } from "@/components/ui/button";
import { accents, type Accent } from "@/components/ui/cx";
import { Icon, pickable } from "@/components/ui/icon";
import { RadioGroup } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";

export const accentNames: Record<Accent, string> = { brass: "Brass", teal: "Teal", violet: "Violet", ember: "Ember", pale: "Pale blue", faint: "Gray" };
export function IconPicker({ value, onChange, accent }: { value: string; onChange: (v: string) => void; accent: string }) {
  return (
    <div role="group" aria-label="Icon" data-accent={accent} className="flex max-h-menu flex-wrap gap-1 overflow-y-auto">
      {pickable.map((n) => (
        <button key={n} type="button" aria-label={n} aria-pressed={n === value} onClick={() => onChange(n)} className="grid size-control place-items-center rounded-control border border-transparent text-muted transition hover:bg-raised hover:text-text aria-pressed:border-accent-line aria-pressed:bg-accent-soft aria-pressed:text-accent max-md:size-touch"><Icon name={n} /></button>
      ))}
    </div>
  );
}
export function AppearanceDialog({ open, onOpenChange, accent, icon, own, onChange }: {
  open: boolean; onOpenChange: (o: boolean) => void; accent: Accent; icon: string; own: boolean; onChange: (p: { accent?: Accent | null; icon?: string | null }) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Appearance" description="Only for this page. Other pages keep the look of their type." footer={own ? <Button look="quiet" onClick={() => onChange({ accent: null, icon: null })}>Use the type’s look</Button> : undefined}>
      <div className="grid gap-6">
        <RadioGroup label="Color" value={accent} onValueChange={(v) => onChange({ accent: v as Accent })} options={accents.map((a) => ({ value: a, label: accentNames[a] }))} className="grid grid-cols-2" />
        <IconPicker value={icon} accent={accent} onChange={(v) => onChange({ icon: v })} />
      </div>
    </Dialog>
  );
}
