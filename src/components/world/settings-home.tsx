"use client";

import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/button";
import { TypeMark } from "@/components/ui/entry";
import { Field, Input } from "@/components/ui/inputs";
import { AssistantSettings } from "@/components/assistant/settings";
import { Tabs } from "@/components/ui/nav";
import { Dialog } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { messageOf } from "@/lib/api";
import { sections } from "@/lib/sections";
import { createRelation, createType, deleteRelation, updateRelation } from "@/server/actions/settings";
import { FIXED_RELATIONS } from "@/lib/world";
import { Backups } from "./backups";
import { useWorld, type RelationType } from "./context";

export const sectionOptions = sections.filter((s) => s.lists).map((s) => ({ value: s.slug, label: s.label }));

function NewType({ onClose }: { onClose: () => void }) {
  const router = useRouter(), [name, setName] = useState(""), [section, setSection] = useState("lore"), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); try { const n = name.trim(); router.push(`/settings/types/${await createType({ name: n, plural: /s$/i.test(n) ? n : `${n}s`, section, group: "Your own", icon: "star", accent: "teal", face: "display" })}`); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="New type" description="You choose its facts, look and template next.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <Field label="Name" error={error || undefined}>{(c) => <Input {...c} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Where its pages are listed">{(c) => <Select {...c} value={section} onValueChange={setSection} options={sectionOptions} />}</Field>
        <Button type="submit" look="primary" loading={busy} disabled={!name.trim()} className="justify-self-end">Create type</Button>
      </form>
    </Dialog>
  );
}
function RelationDialog({ relation, onClose }: { relation: RelationType | null; onClose: () => void }) {
  const [name, setName] = useState(relation?.name ?? ""), [inverse, setInverse] = useState(relation?.inverse ?? ""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { if (relation) await updateRelation(relation.id, { name, inverse }); else await createRelation({ name, inverse }); onClose(); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={relation ? "Edit relation" : "New relation"} description="Each relation reads both ways, so a link makes sense from either page.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="From the first page" help="Such as “teacher of”">{(c) => <Input {...c} autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="From the second page" help="Such as “student of”. Repeat the first if it reads the same both ways." error={error || undefined}>{(c) => <Input {...c} maxLength={80} value={inverse} onChange={(e) => setInverse(e.target.value)} />}</Field>
        <Button type="submit" look="primary" loading={busy} disabled={!name.trim() || !inverse.trim()} className="justify-self-end">{relation ? "Save relation" : "Create relation"}</Button>
      </form>
    </Dialog>
  );
}

function Types() {
  const { types } = useWorld(), [making, setMaking] = useState(false);
  return (
    <div className="grid gap-8">
      <Button data-edits look="primary" className="justify-self-start" onClick={() => setMaking(true)}><PlusIcon aria-hidden className="size-4" />New type</Button>
      {[...Map.groupBy(types, (t) => t.group)].map(([group, list]) => (
        <section key={group}><h2 className="mb-3 font-display text-section font-semibold">{group}</h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((t) => <li key={t.id}><Link href={`/settings/types/${t.id}`} className="flex items-center gap-3 rounded-card border bg-panel p-3 shadow-lit transition hover:border-accent-line hover:bg-raised"><TypeMark type={t} /><span className="min-w-0"><span className="block truncate text-ui-sm font-medium">{t.name}</span><span className="block text-ui-xs text-muted">{t.fields.length === 0 ? "No facts" : t.fields.length === 1 ? "1 fact" : `${t.fields.length} facts`}</span></span></Link></li>)}</ul>
        </section>
      ))}
      {making && <NewType onClose={() => setMaking(false)} />}
    </div>
  );
}
function Relations() {
  const { relations } = useWorld(), toast = useToast(), [editing, setEditing] = useState<RelationType | "new" | null>(null);
  const remove = async (r: RelationType) => { try { const done = await deleteRelation(r.id); if (!done.ok) toast({ title: `“${r.name}” is still in use`, description: `${done.inUse} ${done.inUse === 1 ? "link or fact uses" : "links or facts use"} it. Remove those first.`, error: true }); } catch (e) { toast({ title: "The relation wasn’t removed", description: messageOf(e), error: true }); } };
  return (
    <div className="grid gap-6">
      <Button data-edits look="primary" className="justify-self-start" onClick={() => setEditing("new")}><PlusIcon aria-hidden className="size-4" />New relation</Button>
      <ul className="rounded-card border bg-panel shadow-lit">
        {relations.map((r) => (
          <li key={r.id} className="flex items-center gap-3 border-b px-4 py-1 text-ui-sm last:border-b-0">
            <span className="min-w-0 grow py-2">{r.name}{r.inverse !== r.name && <span className="text-muted"> / {r.inverse}</span>}</span>
            <IconButton label={`Edit ${r.name}`} onClick={() => setEditing(r)}><PencilSimpleIcon /></IconButton>
            {!FIXED_RELATIONS.includes(r.key ?? "") && <IconButton label={`Remove ${r.name}`} onClick={() => void remove(r)}><TrashIcon /></IconButton>}
          </li>
        ))}
      </ul>
      {editing && <RelationDialog relation={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
function CalendarLink() {
  const { calendar } = useWorld(), n = calendar.eras.length;
  return <div className="grid justify-items-start gap-4"><p className="max-w-measure text-ui-sm text-muted">{n ? `Your calendar has ${n} ${n === 1 ? "era" : "eras"}: ${calendar.eras.map((e) => e.title).join(", ")}.` : "Your world has no calendar yet. Name its first era, and pages can have dates."}</p><Button asChild look="primary"><Link href="/settings/calendar">{n ? "Edit the calendar" : "Set up the calendar"}</Link></Button></div>;
}
export const SettingsHome = ({ tab }: { tab?: string }) => <Tabs label="Settings" defaultValue={tab === "assistant" || tab === "backups" ? tab : undefined} tabs={[{ value: "types", label: "Types", content: <Types /> }, { value: "relations", label: "Relations", content: <Relations /> }, { value: "calendar", label: "Calendar", content: <CalendarLink /> }, { value: "assistant", label: "Assistant", content: <AssistantSettings /> }, { value: "backups", label: "Backups", content: <Backups /> }]} />;
