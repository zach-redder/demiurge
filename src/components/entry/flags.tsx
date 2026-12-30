"use client";

import { CheckIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { flagAccent } from "@/components/editor/flag-look";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Field, RadioGroup, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { flagKinds, type FlagKind } from "@/lib/world";
import type { Flag } from "@/server/world/flags";

export function FlagKindLabel({ kind }: { kind: FlagKind }) {
  return <span data-accent={flagAccent[kind]} className="inline-flex items-center gap-1 text-ui-xs text-accent"><Icon name={{ work: "wrench", question: "question", check: "search", idea: "lightbulb" }[kind]} className="size-4" />{flagKinds[kind]}</span>;
}
export function FlagDialog({ about, onClose, onSave }: { about: string; onClose: () => void; onSave: (kind: FlagKind, note: string) => Promise<void> }) {
  const [kind, setKind] = useState<FlagKind>("work"), [note, setNote] = useState(""), [state, setState] = useState<"" | "busy" | "failed">("");
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="Flag this spot" description={about}
      footer={<Button look="primary" loading={state === "busy"} onClick={() => { setState("busy"); onSave(kind, note.trim()).then(onClose, () => setState("failed")); }}>Flag</Button>}>
      <div className="grid gap-4">
        <RadioGroup label="Kind" value={kind} onValueChange={(v) => setKind(v as FlagKind)} options={Object.entries(flagKinds).map(([value, label]) => ({ value, label }))} />
        <Field label="Note" error={state === "failed" ? "The flag wasn’t saved. Try again." : undefined}>{(c) => <Textarea {...c} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}
export function FlagList({ flags, labelOf, onGo, onResolve }: { flags: Flag[]; labelOf: (f: Flag) => string; onGo: (f: Flag) => void; onResolve: (f: Flag) => void }) {
  if (!flags.length) return null;
  return (
    <section aria-label="Open flags" className="rounded-card border bg-panel shadow-lit">
      <h2 className="border-b px-4 py-2 text-ui-sm font-medium">{flags.length === 1 ? "1 open flag" : `${flags.length} open flags`}</h2>
      <ul>
        {flags.map((f) => (
          <li key={f.id} className="flex items-start gap-3 border-b px-4 py-2 last:border-b-0">
            <button type="button" onClick={() => onGo(f)} className="min-w-0 grow rounded-control text-left text-ui-sm transition-colors hover:text-accent">
              <FlagKindLabel kind={f.kind} /><span className="block truncate">{labelOf(f)}</span>{f.note && <span className="block text-muted">{f.note}</span>}
            </button>
            <Button size="sm" look="quiet" onClick={() => onResolve(f)}><CheckIcon aria-hidden className="size-4" />Resolve</Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
