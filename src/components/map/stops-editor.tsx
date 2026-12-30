"use client";

import { ArrowDownIcon, ArrowUpIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { useWorld } from "@/components/world/context";
import { WorldDateInput } from "@/components/world/date-input";
import { PagePicker } from "@/components/world/page-picker";
import { formatTimes } from "@/lib/calendar";
import type { Call } from "@/lib/travel";

export type NamedCall = Call & { title: string };
type Edit = { call: NamedCall; position: number };
function StopDialog({ edit, onClose, onSave }: { edit: Edit; onClose: () => void; onSave: (e: Edit) => void }) {
  const [call, setCall] = useState(edit.call), [picking, setPicking] = useState(false);
  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={edit.call.placeId ? "Edit stop" : "Add a stop"} footer={<Button look="primary" disabled={!call.placeId} onClick={() => { onSave({ ...edit, call: { ...call, note: call.note?.trim() ?? "" } }); onClose(); }}>{edit.call.placeId ? "Save stop" : "Add stop"}</Button>}>
        <div className="grid gap-4">
          <div className="grid justify-items-start gap-2"><span aria-hidden className="text-ui-sm font-medium">Place</span><Button aria-label={call.title ? `Place: ${call.title}` : "Choose a place"} onClick={() => setPicking(true)}>{call.title || "Choose a place"}</Button></div>
          <WorldDateInput label="Arrives" value={call.arrives} onChange={(arrives) => setCall({ ...call, arrives })} />
          <WorldDateInput label="Leaves" value={call.leaves} onChange={(leaves) => setCall({ ...call, leaves })} />
          <Field label="What happens there">{(c) => <Textarea {...c} rows={2} maxLength={1000} value={call.note ?? ""} onChange={(e) => setCall({ ...call, note: e.target.value })} />}</Field>
        </div>
      </Dialog>
      <PagePicker open={picking} onOpenChange={setPicking} title="Place" onPick={(p) => setCall((c) => ({ ...c, placeId: p.id, title: p.title }))} />
    </>
  );
}
/** The stops of a journey, in order. Dates are optional; stops without them are spread between those that have them. */
export function StopsEditor({ calls, onPut, onRemove }: { calls: NamedCall[]; /** Several at once when their order changed */ onPut: (list: { call: NamedCall; position: number }[]) => void; onRemove: (id: string) => void }) {
  const { calendar } = useWorld(), [edit, setEdit] = useState<Edit | null>(null);
  const move = (i: number, by: number) => { const list = [...calls], [x] = list.splice(i, 1); list.splice(i + by, 0, x); onPut(list.map((call, position) => ({ call, position }))); };
  return (
    <div className="grid gap-3">
      {calls.length ? (
        <ol className="border-l pl-4">
          {calls.map((c, i) => { const when = formatTimes(calendar, { from: c.arrives ?? undefined, to: c.leaves ?? undefined }); return (
            <li key={c.id} className="relative pb-3 text-ui-sm last:pb-0">
              <span aria-hidden className="absolute -left-4 top-2 size-2 -translate-x-1/2 rounded-full bg-brass" />
              <div className="flex items-center gap-1"><span className="min-w-0 grow truncate">{c.title}</span>
                <IconButton label={`Move ${c.title} up`} className="size-6 max-md:size-touch" disabled={!i} onClick={() => move(i, -1)}><ArrowUpIcon /></IconButton><IconButton label={`Move ${c.title} down`} className="size-6 max-md:size-touch" disabled={i === calls.length - 1} onClick={() => move(i, 1)}><ArrowDownIcon /></IconButton>
                <IconButton label={`Edit the stop at ${c.title}`} className="size-6 max-md:size-touch" onClick={() => setEdit({ call: c, position: i })}><PencilSimpleIcon /></IconButton><IconButton label={`Remove the stop at ${c.title}`} className="size-6 max-md:size-touch" onClick={() => onRemove(c.id)}><TrashIcon /></IconButton></div>
              <p className="text-ui-xs text-muted">{when || "No date"}</p>{c.note && <p className="mt-1 text-muted">{c.note}</p>}
            </li>
          ); })}
        </ol>
      ) : <p className="text-ui-sm text-muted">Add each place in order. With dates, the map shows where the traveller is at any moment.</p>}
      <Button data-edits size="sm" className="justify-self-start" onClick={() => setEdit({ call: { id: crypto.randomUUID(), placeId: "", title: "", arrives: null, leaves: null, note: "" }, position: calls.length })}><PlusIcon aria-hidden className="size-4" />Add a stop</Button>
      {edit && <StopDialog edit={edit} onClose={() => setEdit(null)} onSave={(e) => onPut([e])} />}
    </div>
  );
}
