"use client";

import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, EyeSlashIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { IconPicker, accentNames } from "@/components/entry/appearance";
import { RichText } from "@/components/editor/rich-text";
import { Button, IconButton } from "@/components/ui/button";
import { accents, type Accent } from "@/components/ui/cx";
import { TypeMark } from "@/components/ui/entry";
import { SaveIndicator, type SaveState } from "@/components/ui/feedback";
import { Checkbox, Field, Input, RadioGroup } from "@/components/ui/inputs";
import { Confirm, Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { messageOf } from "@/lib/api";
import type { Doc } from "@/lib/doc";
import { workspaces, type Workspace } from "@/lib/work";
import { fieldKinds, isLinkKind, type FieldKind } from "@/lib/world";
import { bringBackField, createField, deleteField, deleteType, reorderFields, updateField, updateTemplate, updateType } from "@/server/actions/settings";
import { useWorld, type EntryType } from "./context";
import { MultiPick } from "./filter-bar";
import { sectionOptions } from "./settings-home";
import { TokenInput } from "./token-input";

type FieldDef = EntryType["fields"][number];
type Look = Parameters<typeof updateType>[1];

/** Saves shortly after the last change, one request at a time, and again if one fails. */
function useQuietSave() {
  const [state, setState] = useState<SaveState>("saved"), jobs = useRef(new Map<string, () => Promise<unknown>>()), timer = useRef<ReturnType<typeof setTimeout>>(undefined), running = useRef(false), run = useRef(async () => {});
  useEffect(() => {
    run.current = async () => {
      if (running.current) return;
      running.current = true;
      for (const [key, job] of [...jobs.current]) try { await job(); if (jobs.current.get(key) === job) jobs.current.delete(key); } catch { setState("offline"); running.current = false; timer.current = setTimeout(() => void run.current(), 5000); return; }
      running.current = false;
      if (jobs.current.size) void run.current(); else setState("saved");
    };
    return () => { clearTimeout(timer.current); void run.current(); };
  }, []);
  const save = (key: string, job: () => Promise<unknown>) => { jobs.current.set(key, job); setState((s) => (s === "offline" ? s : "saving")); clearTimeout(timer.current); timer.current = setTimeout(() => void run.current(), 700); };
  return [state, save] as const;
}

function FieldDialog({ typeId, field, onClose }: { typeId: string; field: FieldDef | null; onClose: () => void }) {
  const { types, relations } = useWorld(), related = relations.find((r) => r.key === "related")?.id ?? "";
  const [label, setLabel] = useState(field?.label ?? ""), [kind, setKind] = useState<FieldKind>(field?.kind ?? "text"), [secret, setSecret] = useState(field?.secret ?? false), [choices, setChoices] = useState(field?.options.choices ?? []), [to, setTo] = useState(field?.options.typeIds ?? []), [spaces, setSpaces] = useState(field?.options.workspaces);
  const [relation, setRelation] = useState(`${field?.options.relationTypeId ?? related}${field?.options.inverse ? "<" : ">"}`), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const options = kind === "choice" ? { choices, ...(spaces ? { workspaces: Object.fromEntries(Object.entries(spaces).filter(([k]) => choices.includes(k))) } : {}) } : isLinkKind(kind) ? { typeIds: to, relationTypeId: relation.slice(0, -1), inverse: relation.endsWith("<") } : {};
    try { if (field) await updateField(field.id, { label, secret, options }); else await createField(typeId, { label, kind, secret, options }); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={field ? "Edit fact" : "New fact"}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Name" error={error || undefined}>{(c) => <Input {...c} autoFocus maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />}</Field>
        <Field label="Holds" help={field ? "This can’t change once a fact exists, because saved answers depend on it." : undefined}>{(c) => <Select {...c} disabled={Boolean(field)} value={kind} onValueChange={(v) => setKind(v as FieldKind)} options={Object.entries(fieldKinds).map(([value, l]) => ({ value, label: l }))} />}</Field>
        {kind === "choice" && <div className="grid gap-2"><p className="text-ui-sm font-medium">Choices</p><TokenInput label="Choices" placeholder="Add a choice" comma={false} values={choices} onChange={setChoices} /></div>}
        {spaces && <fieldset className="grid gap-2"><legend className="mb-2 text-ui-sm font-medium">Workspace for each</legend><ul className="grid max-h-menu gap-2 overflow-y-auto">{choices.map((c) => <li key={c} className="grid grid-cols-2 items-center gap-3 text-ui-sm"><span className="truncate">{c}</span><Select aria-label={`Workspace for ${c}`} value={spaces[c] ?? "none"} onValueChange={(v) => setSpaces(({ [c]: _, ...rest } = {}) => (v === "none" ? rest : { ...rest, [c]: v as Workspace }))} options={[{ value: "none", label: "None yet" }, ...Object.entries(workspaces).map(([value, label]) => ({ value, label }))]} /></li>)}</ul></fieldset>}
        {isLinkKind(kind) && <>
          <Field label="The linked page is, to this one">{(c) => <Select {...c} value={relation} onValueChange={setRelation} options={relations.filter((r) => r.key !== "mentions").flatMap((r) => [{ value: `${r.id}>`, label: `${r.name}` }, ...(r.inverse === r.name ? [] : [{ value: `${r.id}<`, label: r.inverse }])])} />}</Field>
          <div className="flex items-center gap-3"><p className="text-ui-sm font-medium">Offer only</p><MultiPick label="Types" options={types.filter((t) => t.key !== "inbox").map((t) => ({ value: t.id, label: t.name }))} values={to} onChange={setTo} /></div>
        </>}
        <Checkbox label="Secret: hidden when you present your world" checked={secret} onCheckedChange={(v) => setSecret(v === true)} />
        <Button type="submit" look="primary" loading={busy} disabled={!label.trim()} className="justify-self-end">{field ? "Save fact" : "Add fact"}</Button>
      </form>
    </Dialog>
  );
}

export function TypeEditor({ type, fixed }: { type: EntryType; fixed: boolean }) {
  const router = useRouter(), toast = useToast(), [state, save] = useQuietSave();
  const [look, setLook] = useState({ name: type.name, plural: type.plural, section: type.section, icon: type.icon, accent: type.accent as Accent, face: type.face }), [editing, setEditing] = useState<FieldDef | "new" | null>(null), [removing, setRemoving] = useState(false), waiting = useRef<Look>({});
  const set = (patch: Partial<typeof look>) => {
    setLook((l) => ({ ...l, ...patch }));
    // An empty name is a name being retyped, so it waits.
    waiting.current = Object.fromEntries(Object.entries({ ...waiting.current, ...patch }).filter(([, v]) => String(v).trim()));
    save("look", async () => { const sent = waiting.current; await updateType(type.id, sent); });
  };
  const run = async (what: () => Promise<unknown>) => { try { await what(); } catch (e) { toast({ title: "That didn’t work", description: messageOf(e), error: true }); } };
  const move = (i: number, by: number) => { const ids = type.fields.map((f) => f.id), [id] = ids.splice(i, 1); ids.splice(i + by, 0, id); void run(() => reorderFields(ids)); };
  const remove = () => run(async () => { const r = await deleteType(type.id); if (r.ok) { router.push("/settings"); toast({ title: `${type.name} removed` }); } else toast({ title: `${type.name} is still in use`, description: `${r.inUse} ${r.inUse === 1 ? "page has" : "pages have"} this type, counting the trash. Change or delete those first.`, error: true }); });
  return (
    <div className="mx-auto max-w-page px-4 pb-24 pt-8 md:px-12">
      <div className="flex items-center justify-between"><Button asChild size="sm" look="quiet"><Link href="/settings"><ArrowLeftIcon aria-hidden className="size-4" />Settings</Link></Button><SaveIndicator state={state} /></div>
      <div className="mt-4 flex items-center gap-4"><TypeMark type={look} size="lg" /><h1 className="font-reading text-title-sm font-semibold md:text-title">{look.name || "Unnamed type"}</h1></div>
      <div className="mt-8 grid gap-12 lg:grid-cols-2">
        <section aria-labelledby="look" className="grid content-start gap-4">
          <h2 id="look" className="font-display text-section font-semibold">Name and look</h2>
          <Field label="Name">{(c) => <Input {...c} maxLength={80} value={look.name} onChange={(e) => set({ name: e.target.value })} />}</Field>
          <Field label="Plural">{(c) => <Input {...c} maxLength={80} value={look.plural} onChange={(e) => set({ plural: e.target.value })} />}</Field>
          <Field label="Where its pages are listed">{(c) => <Select {...c} value={look.section} onValueChange={(section) => set({ section })} options={sectionOptions} />}</Field>
          <Field label="Titles">{(c) => <Select {...c} value={look.face} onValueChange={(v) => set({ face: v as "display" | "reading" })} options={[{ value: "display", label: "Carved capitals, for places, people and things" }, { value: "reading", label: "Book type, for stories and notes" }]} />}</Field>
          <div><p className="mb-2 text-ui-sm font-medium">Color</p><RadioGroup label="Color" value={look.accent} onValueChange={(v) => set({ accent: v as Accent })} options={accents.map((a) => ({ value: a, label: accentNames[a] }))} className="grid grid-cols-3" /></div>
          <div><p className="mb-2 text-ui-sm font-medium">Icon</p><IconPicker value={look.icon} accent={look.accent} onChange={(icon) => set({ icon })} /></div>
        </section>
        <section aria-labelledby="facts" className="grid content-start gap-4">
          <h2 id="facts" className="font-display text-section font-semibold">Facts</h2>
          {type.fields.length ? <ul className="rounded-card border bg-panel shadow-lit">
            {type.fields.map((f, i) => (
              <li key={f.id} className="flex items-center gap-1 border-b py-1 pl-4 pr-1 text-ui-sm last:border-b-0">
                <span className="min-w-0 grow"><span className="flex items-center gap-1">{f.label}{f.secret && <EyeSlashIcon aria-label="Secret" className="size-4 text-faint" />}</span><span className="block text-ui-xs text-muted">{fieldKinds[f.kind]}</span></span>
                <IconButton label={`Move ${f.label} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUpIcon /></IconButton>
                <IconButton label={`Move ${f.label} down`} disabled={i === type.fields.length - 1} onClick={() => move(i, 1)}><ArrowDownIcon /></IconButton>
                <IconButton label={`Edit ${f.label}`} onClick={() => setEditing(f)}><PencilSimpleIcon /></IconButton>
                {!f.key && <IconButton label={`Remove ${f.label}`} onClick={() => void run(async () => { await deleteField(f.id); toast({ title: `${f.label} removed`, description: "What pages say in it is kept.", action: { label: "Undo", onClick: () => void run(() => bringBackField(f.id)) } }); })}><TrashIcon /></IconButton>}
              </li>
            ))}
          </ul> : <p className="text-ui-sm text-muted">No facts yet. Facts are the short answers in the box beside a page, such as a homeworld or an age.</p>}
          <Button data-edits className="justify-self-start" onClick={() => setEditing("new")}><PlusIcon aria-hidden className="size-4" />Add a fact</Button>
        </section>
      </div>
      <section aria-labelledby="template" className="mt-12 border-t pt-8">
        <h2 id="template" className="font-display text-section font-semibold">Template</h2>
        <p className="mb-4 mt-1 max-w-measure text-ui-sm text-muted">New pages of this type start with this text. Pages you already have don’t change.</p>
        <div className="max-w-measure rounded-card border bg-panel p-4 md:p-6"><RichText value={type.template as Doc | null} label="Template" placeholder="Add headings and prompts" onChange={(read) => save("template", () => updateTemplate(type.id, read()))} /></div>
      </section>
      {!fixed && <div className="mt-12 border-t pt-8"><Button look="danger" onClick={() => setRemoving(true)}><TrashIcon aria-hidden className="size-4" />Remove this type</Button></div>}
      <Confirm open={removing} onOpenChange={setRemoving} title={`Remove ${type.name}?`} description="Only a type with no pages can be removed." action="Remove type" onConfirm={() => void remove()} />
      {editing && <FieldDialog typeId={type.id} field={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
