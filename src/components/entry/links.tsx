"use client";

import { PencilSimpleIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Combobox } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { useWorld } from "@/components/world/context";
import { EntryLink } from "@/components/world/entry-link";
import { PagePicker } from "@/components/world/page-picker";
import { WorldDateInput } from "@/components/world/date-input";
import { formatTimes, type WorldDate } from "@/lib/calendar";
import { describeConnection, linkPages, unlinkPages } from "@/server/actions/entries";
import type { EntryLink as Link } from "@/server/world/entries";

/** When a connection held, and anything worth remembering about it. */
export function AboutLink({ link, onClose }: { link: Link; onClose: () => void }) {
  const toast = useToast(), [note, setNote] = useState(link.note), [starts, setStarts] = useState<WorldDate | null>(link.starts), [ends, setEnds] = useState<WorldDate | null>(link.ends), [busy, setBusy] = useState(false);
  const save = async () => { setBusy(true); try { await describeConnection(link.id, { note: note.trim(), starts, ends }); onClose(); } catch { toast({ title: "That wasn’t saved", description: "Try again.", error: true }); setBusy(false); } };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title={`${link.relation} ${link.entry.title}`}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Note">{(c) => <Input {...c} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <WorldDateInput label="From" value={starts} onChange={setStarts} />
        <WorldDateInput label="Until" value={ends} onChange={setEnds} />
        <Button type="submit" look="primary" loading={busy} className="justify-self-end">Save</Button>
      </form>
    </Dialog>
  );
}

/** How many links of one kind are listed before the rest is asked for */
const FEW = 10;
/** Links under the name of their relation, as read from this page. */
export function LinkGroups({ links, headings = "h3", empty }: { links: Link[]; headings?: "h3" | "h4"; empty: string }) {
  const toast = useToast(), { calendar } = useWorld(), [about, setAbout] = useState<Link | null>(null), [all, setAll] = useState<ReadonlySet<string>>(new Set()), Heading = headings, groups = Map.groupBy(links, (l) => l.relation);
  if (!links.length) return <p className="text-ui-sm text-muted">{empty}</p>;
  return (
    <div className="grid gap-6">
      {[...groups].map(([name, list]) => (
        <section key={name}>
          <Heading className="text-ui-sm font-medium text-muted first-letter:uppercase">{name}</Heading>
          <ul className="mt-2 grid gap-3">
            {(all.has(name) ? list : list.slice(0, FEW)).map((l) => (
              <li key={l.id} className="group text-ui-sm">
                <span className="flex items-center gap-1">
                  <EntryLink entry={l.entry} />
                  {(l.origin === "manual" || l.origin === "field") && <button type="button" data-edits aria-label={`Describe the link to ${l.entry.title}`} onClick={() => setAbout(l)} className="grid size-6 shrink-0 place-items-center rounded-control text-faint opacity-0 transition hover:text-text focus-visible:opacity-100 group-hover:opacity-100 max-md:size-touch max-md:opacity-100"><PencilSimpleIcon aria-hidden className="size-3" /></button>}
                  {l.origin === "manual" && <button type="button" data-edits aria-label={`Remove the link to ${l.entry.title}`} onClick={() => void unlinkPages(l.id).catch(() => toast({ title: "That link wasn’t removed", error: true }))} className="grid size-6 shrink-0 place-items-center rounded-control text-faint opacity-0 transition hover:text-text focus-visible:opacity-100 group-hover:opacity-100 max-md:size-touch max-md:opacity-100"><XIcon aria-hidden className="size-3" /></button>}
                </span>
                {(l.starts || l.ends) && <p className="mt-1 pl-6 text-ui-xs text-muted">{formatTimes(calendar, { from: l.starts ?? undefined, to: l.ends ?? undefined })}</p>}
                {(l.spot || l.note) && <p className="mt-1 pl-6 text-muted">{[l.spot, l.note].filter(Boolean).join(": ")}</p>}
                {l.contexts.map((c) => <p key={c} className="mt-1 border-l-2 pl-4 font-reading text-ui-sm text-muted">{c}</p>)}
              </li>
            ))}
          </ul>
          {list.length > FEW && !all.has(name) && <button type="button" onClick={() => setAll(new Set([...all, name]))} className="mt-3 text-ui-xs text-muted underline underline-offset-4 transition-colors hover:text-text max-md:min-h-touch">Show all {list.length}</button>}
        </section>
      ))}
      {about && <AboutLink link={about} onClose={() => setAbout(null)} />}
    </div>
  );
}

export function AddLink({ self, people }: { self: { id: string; title: string }; /** Only to another person */ people?: boolean }) {
  const { relations, key } = useWorld(), toast = useToast();
  const [open, setOpen] = useState(false), [picking, setPicking] = useState(false), [target, setTarget] = useState<{ id: string; title: string } | null>(null), [relation, setRelation] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  // One choice for each way of reading a relation, so nobody has to think about direction.
  const options = relations.filter((r) => r.key !== "mentions").flatMap((r) => [{ value: `${r.id}>`, label: r.name }, ...(r.inverse === r.name ? [] : [{ value: `${r.id}<`, label: r.inverse }])]);
  const chosen = relation || options.find((o) => o.label === "related to")?.value || options[0]?.value || "";
  const save = async () => {
    if (!target) return;
    setBusy(true);
    try { await linkPages({ sourceId: self.id, targetId: target.id, relationTypeId: chosen.slice(0, -1), backwards: chosen.endsWith("<"), note: note.trim() }); setOpen(false); setTarget(null); setNote(""); }
    catch { toast({ title: "That link wasn’t saved", description: "Try again.", error: true }); } finally { setBusy(false); }
  };
  return (
    <>
      <Button data-edits size="sm" onClick={() => setOpen(true)}><PlusIcon aria-hidden className="size-4" />{people ? "Add a relationship" : "Add a link"}</Button>
      <Dialog open={open} onOpenChange={setOpen} title={people ? "Add a relationship" : "Add a link"} footer={<Button look="primary" disabled={!target} loading={busy} onClick={() => void save()}>Add link</Button>}>
        <div className="grid gap-4">
          <Field label={`${self.title} is…`}>{(c) => <Combobox {...c} label="Relation" options={options} value={chosen} onChange={setRelation} placeholder="Choose a relation" empty="No relation has that name. Add one in Settings." />}</Field>
          <Field label={people ? "Person" : "Page"}>{(c) => <Button {...c} aria-label={`${people ? "Person" : "Page"}: ${target?.title || (people ? "choose a person" : "choose a page")}`} onClick={() => setPicking(true)}>{target?.title ?? (people ? "Choose a person" : "Choose a page")}</Button>}</Field>
          <Field label="Note" help="Anything worth remembering about this link">{(c) => <Input {...c} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        </div>
      </Dialog>
      <PagePicker open={picking} onOpenChange={setPicking} title={people ? "Who is it?" : "Link to"} {...(people && key("character") ? { filters: { type: [key("character")!.id] }, createAs: [key("character")!.id] } : {})} exclude={[self.id]} onPick={setTarget} />
    </>
  );
}
