"use client";

import { FileTextIcon, PaperclipIcon, PencilSimpleIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { MediaPicker } from "@/components/world/media-picker";
import { PagePicker } from "@/components/world/page-picker";
import { messageOf } from "@/lib/api";
import { currencies, formatMoney, fromAmount, toAmount, totals } from "@/lib/money";
import { formatWhen } from "@/lib/release";
import { commissionStatuses, taskStatuses, type CommissionStatus, type TaskStatus } from "@/lib/story";
import { createCommission, createTask, deleteCommission, deleteTask, deliverFiles, removeDelivery, updateCommission, updateTask } from "@/server/actions/stories";
import type { Production } from "@/server/world/production";

type Task = Production["tasks"][number];
type Commission = Production["commissions"][number];
type Person = { id: string; title: string } | null;
const statusOptions = Object.entries(taskStatuses).map(([value, label]) => ({ value, label }));
const today = () => new Date().toLocaleDateString("sv"); // Local date as 2031-06-14
const Due = ({ on, done }: { on: string | null; done: boolean }) => { if (!on) return null; const late = !done && on < today(); return <span suppressHydrationWarning data-accent="ember" className={late ? "text-accent" : "text-muted"}>{late ? "Was due " : "Due "}{formatWhen(on)}</span>; };

function CreatorField({ label, value, onChange }: { label: string; value: Person; onChange: (p: Person) => void }) {
  const { key } = useWorld(), [open, setOpen] = useState(false), type = key("creator")?.id;
  return (
    <>
      <Field label={label}>{(c) => <span className="flex gap-2"><Button {...c} onClick={() => setOpen(true)}>{value?.title ?? "Me"}</Button>{value && <Button look="quiet" onClick={() => onChange(null)}>Me instead</Button>}</span>}</Field>
      <PagePicker open={open} onOpenChange={setOpen} title="Creator" filters={type ? { type: [type] } : {}} createAs={type ? [type] : undefined} onPick={onChange} />
    </>
  );
}
function TaskDialog({ entryId, task, who, onClose }: { entryId: string; task: Task | null; who: Person; onClose: () => void }) {
  const [title, setTitle] = useState(task?.title ?? ""), [dueOn, setDue] = useState(task?.dueOn ?? ""), [person, setPerson] = useState(who), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { const input = { title: title.trim(), dueOn: dueOn || null, creatorId: person?.id ?? null, status: task?.status ?? ("todo" as const) }; if (task) await updateTask(task.id, input); else await createTask(entryId, input); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={task ? "Edit task" : "New task"}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="What needs doing" error={error || undefined}>{(c) => <Input {...c} autoFocus maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Due">{(c) => <Input {...c} type="date" value={dueOn} onChange={(e) => setDue(e.target.value)} />}</Field>
        <CreatorField label="Who does it" value={person} onChange={setPerson} />
        <Button type="submit" look="primary" loading={busy} disabled={!title.trim()} className="justify-self-end">{task ? "Save task" : "Add task"}</Button>
      </form>
    </Dialog>
  );
}
function CommissionDialog({ entryId, commission: c, who, onClose }: { entryId: string; commission: Commission | null; who: Person; onClose: () => void }) {
  const { key } = useWorld(), type = key("creator")?.id, [picking, setPicking] = useState(false);
  const [ask, setAsk] = useState(c?.ask ?? ""), [person, setPerson] = useState(who), [currency, setCurrency] = useState(c?.currency ?? "USD"), [amount, setAmount] = useState(c ? fromAmount(c.amount, c.currency) : ""), [dueOn, setDue] = useState(c?.dueOn ?? ""), [note, setNote] = useState(c?.note ?? ""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const input = { ask: ask.trim(), creatorId: person?.id ?? null, currency: currency as (typeof currencies)[number], amount: toAmount(amount, currency), dueOn: dueOn || null, note, status: c?.status ?? ("Briefed" as const) };
    try { if (c) await updateCommission(c.id, input); else await createCommission(entryId, input); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  };
  return (
    <>
      <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={c ? "Edit commission" : "New commission"}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label="What you’re asking for" error={error || undefined}>{(p) => <Textarea {...p} rows={2} maxLength={2000} value={ask} onChange={(e) => setAsk(e.target.value)} />}</Field>
          <Field label="From">{(p) => <Button {...p} onClick={() => setPicking(true)}>{person?.title ?? "Choose a creator"}</Button>}</Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Amount">{(p) => <Input {...p} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field><Field label="Currency">{(p) => <Select {...p} value={currency} onValueChange={setCurrency} options={currencies.map((x) => ({ value: x, label: x }))} />}</Field></div>
          <Field label="Due">{(p) => <Input {...p} type="date" value={dueOn} onChange={(e) => setDue(e.target.value)} />}</Field>
          <Field label="Note" help="Terms, sizes, rights">{(p) => <Textarea {...p} rows={2} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          <Button type="submit" look="primary" loading={busy} disabled={!ask.trim()} className="justify-self-end">{c ? "Save commission" : "Add commission"}</Button>
        </form>
      </Dialog>
      <PagePicker open={picking} onOpenChange={setPicking} title="Creator" filters={type ? { type: [type] } : {}} createAs={type ? [type] : undefined} onPick={setPerson} />
    </>
  );
}

export function Totals({ list }: { list: Commission[] }) {
  const sums = totals(list);
  if (!sums.length) return null;
  return <div className="flex flex-wrap gap-x-12 gap-y-3">{sums.map((t) => <dl key={t.currency} className="flex gap-6"><div><dt className="text-ui-xs text-muted">Owed</dt><dd className="font-reading text-title-sm">{formatMoney(t.owed, t.currency)}</dd></div><div><dt className="text-ui-xs text-muted">Paid</dt><dd className="font-reading text-title-sm">{formatMoney(t.paid, t.currency)}</dd></div></dl>)}</div>;
}

/** Tasks and commissions: for one piece when `entryId` is given, otherwise everything that's open. */
export function ProductionBoard({ data, entryId }: { data: Production; entryId?: string }) {
  const toast = useToast(), pages = new Map(data.pages.map((p) => [p.id, p])), person = (id: string | null) => (id ? pages.get(id) ?? null : null);
  const [task, setTask] = useState<Task | "new" | null>(null), [deal, setDeal] = useState<Commission | "new" | null>(null), [files, setFiles] = useState<string | null>(null);
  const run = (what: Promise<unknown>, failed: string) => void what.catch((e) => toast({ title: failed, description: messageOf(e), error: true }));
  const undoable = (title: string, act: (gone: boolean) => Promise<void>) => run(act(true).then(() => toast({ title, action: { label: "Undo", onClick: () => run(act(false), "It wasn’t brought back") } })), "It wasn’t removed");
  return (
    <div className="grid gap-12">
      <section aria-labelledby="tasks">
        <div className="mb-4 flex items-center gap-3"><h2 id="tasks" className="grow font-display text-section font-semibold">{entryId ? "Tasks" : "Open tasks"}</h2>{entryId && <Button data-edits size="sm" onClick={() => setTask("new")}><PlusIcon aria-hidden className="size-4" />New task</Button>}</div>
        {data.tasks.length ? <ul className="rounded-card border bg-panel shadow-lit">
          {data.tasks.map((t) => {
            const piece = pages.get(t.entryId), who = person(t.creatorId);
            return (
              <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b py-2 pl-4 pr-2 text-ui-sm last:border-b-0">
                <span className="min-w-list grow basis-1/3 max-md:min-w-0"><span className={t.status === "done" ? "text-muted line-through decoration-faint" : ""}>{t.title}</span>{!entryId && piece && <span className="mt-1 block"><EntryLink entry={piece} /></span>}</span>
                {who && <EntryLink entry={who} />}<Due on={t.dueOn} done={t.status === "done"} />
                <span className="w-24 grow-0"><Select aria-label={`Status of ${t.title}`} value={t.status} onValueChange={(v) => run(updateTask(t.id, { status: v as TaskStatus }), "The status wasn’t saved")} options={statusOptions} /></span>
                <span className="flex"><IconButton label={`Edit ${t.title}`} onClick={() => setTask(t)}><PencilSimpleIcon /></IconButton><IconButton label={`Remove ${t.title}`} onClick={() => undoable("Task removed", (gone) => deleteTask(t.id, gone))}><TrashIcon /></IconButton></span>
              </li>
            );
          })}
        </ul> : <p className="text-ui-sm text-muted">{entryId ? "Nothing to do yet." : "No open tasks. Add them on a piece’s Production tab."}</p>}
      </section>
      <section aria-labelledby="commissions">
        <div className="mb-4 flex items-center gap-3"><h2 id="commissions" className="grow font-display text-section font-semibold">Commissions</h2>{entryId && <><Button asChild size="sm"><Link href={`/e/${entryId}/brief`}><FileTextIcon aria-hidden className="size-4" />Open the brief</Link></Button><Button data-edits size="sm" onClick={() => setDeal("new")}><PlusIcon aria-hidden className="size-4" />New commission</Button></>}</div>
        {data.commissions.length ? <div className="grid gap-6"><Totals list={data.commissions} /><ul className="grid gap-3">
          {data.commissions.map((c) => {
            const piece = pages.get(c.entryId), who = person(c.creatorId);
            return (
              <li key={c.id} className="rounded-card border bg-panel p-4 text-ui-sm shadow-lit">
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <div className="min-w-0 grow basis-1/3"><p className="font-medium">{c.ask}</p><p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">{who && <EntryLink entry={who} />}{!entryId && piece && <EntryLink entry={piece} />}<Due on={c.dueOn} done={c.status === "Delivered" || c.status === "Paid"} /></p>{c.note && <p className="mt-2 max-w-measure text-muted">{c.note}</p>}</div>
                  <span className="pt-2">{formatMoney(c.amount, c.currency)}</span>
                  <span className="w-36"><Select aria-label={`Status of ${c.ask}`} value={c.status} onValueChange={(v) => run(updateCommission(c.id, { status: v as CommissionStatus }), "The status wasn’t saved")} options={commissionStatuses.map((x) => ({ value: x, label: x }))} /></span>
                  <span className="flex"><IconButton label={`Edit ${c.ask}`} onClick={() => setDeal(c)}><PencilSimpleIcon /></IconButton><IconButton label={`Remove ${c.ask}`} onClick={() => undoable("Commission removed", (gone) => deleteCommission(c.id, gone))}><TrashIcon /></IconButton></span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {c.files.map((f) => <span key={f.id} className="flex items-center rounded-full border bg-raised pl-3 text-ui-xs"><Link href={`/e/${f.entryId}`} className="transition-colors hover:text-brass">{f.title}</Link><button type="button" aria-label={`Take ${f.title} off this commission`} onClick={() => run(removeDelivery(f.id), "The file is still attached")} className="grid size-6 place-items-center text-faint transition-colors hover:text-text max-md:size-touch"><XIcon aria-hidden className="size-3" /></button></span>)}
                  <Button size="sm" look="quiet" onClick={() => setFiles(c.id)}><PaperclipIcon aria-hidden className="size-4" />Add delivered files</Button>
                </div>
              </li>
            );
          })}
        </ul></div> : <p className="text-ui-sm text-muted">{entryId ? "Nothing commissioned for this piece." : "No commissions yet."}</p>}
      </section>
      {task && <TaskDialog entryId={task === "new" ? entryId! : task.entryId} task={task === "new" ? null : task} who={task === "new" ? null : person(task.creatorId)} onClose={() => setTask(null)} />}
      {deal && <CommissionDialog entryId={deal === "new" ? entryId! : deal.entryId} commission={deal === "new" ? null : deal} who={deal === "new" ? null : person(deal.creatorId)} onClose={() => setDeal(null)} />}
      <MediaPicker open={files !== null} onOpenChange={(o) => { if (!o) setFiles(null); }} kind="image" multiple onPick={(ids) => { if (files) run(deliverFiles(files, ids).then(() => toast({ title: "Files added", description: "They’re credited to the creator in the library." })), "The files weren’t added"); }} />
    </div>
  );
}
