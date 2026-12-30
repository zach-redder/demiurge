"use client";

import { BookmarkSimpleIcon, CaretDownIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Checkbox, Field, Input, SearchInput } from "@/components/ui/inputs";
import { Dialog, Popover } from "@/components/ui/overlays";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { messageOf, toParams } from "@/lib/api";
import { canons, type Canon, type ViewFilters } from "@/lib/world";
import { saveView } from "@/server/actions/entries";
import { useWorld } from "./context";
import { PagePicker } from "./page-picker";

export function MultiPick({ label, options, values, onChange }: { label: string; options: { value: string; label: string }[]; values: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  if (!options.length) return null;
  return (
    <Popover aria-label={label} className="grid max-h-list gap-1 overflow-y-auto p-3" trigger={<Button size="sm" className={cx(values.length && "border-brass")}>{label}{values.length ? `: ${values.length === 1 ? options.find((o) => o.value === values[0])?.label ?? 1 : values.length}` : ""}<CaretDownIcon aria-hidden className="size-3" /></Button>}>
      {options.length > 10 && <SearchInput aria-label={`Search ${label.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} />}
      {options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())).map((o) => <Checkbox key={o.value} label={o.label} checked={values.includes(o.value)} onCheckedChange={(on) => onChange(on ? [...values, o.value] : values.filter((v) => v !== o.value))} />)}
    </Popover>
  );
}

/** Filters live in the address, so any list can be bookmarked, saved or gone back to. */
export function FilterBar({ filters, section, linksTo, autoFocus }: { filters: ViewFilters; section?: string; linksTo?: { id: string; title: string } | null; autoFocus?: boolean }) {
  const { types, tags } = useWorld(), router = useRouter(), path = usePathname(), toast = useToast();
  const [q, setQ] = useState(filters.q ?? ""), [busy, start] = useTransition(), timer = useRef<ReturnType<typeof setTimeout>>(undefined), [open, setOpen] = useState<"" | "links" | "save">(""), [name, setName] = useState(""), [pin, setPin] = useState(true);
  const go = (next: ViewFilters) => start(() => router.replace(`${path}?${toParams({ ...next, section: undefined })}`, { scroll: false }));
  const set = (patch: Partial<ViewFilters>) => { clearTimeout(timer.current); go({ ...filters, q: q || undefined, ...patch }); };
  useEffect(() => () => clearTimeout(timer.current), []);
  const mine = types.filter((t) => (section ? t.section === section : t.key !== "inbox")), any = Boolean(filters.q || filters.type?.length || filters.tag?.length || filters.canon?.length || filters.linksTo);
  const save = async () => { try { await saveView({ name, pin, filters: { ...filters, ...(section ? { section } : {}) } }); setOpen(""); setName(""); toast({ title: pin ? "View saved and pinned" : "View saved" }); } catch (e) { toast({ title: "The view wasn’t saved", description: messageOf(e), error: true }); } };
  return (
    <div role="search" aria-busy={busy} className="grid gap-3">
      <SearchInput autoFocus={autoFocus} aria-label="Search" placeholder="Search names and text" value={q} onChange={(e) => { const v = e.target.value; setQ(v); clearTimeout(timer.current); timer.current = setTimeout(() => go({ ...filters, q: v.trim() || undefined }), 200); }} />
      <div className="flex flex-wrap items-center gap-2">
        {mine.length > 1 && <MultiPick label="Type" options={mine.map((t) => ({ value: t.id, label: t.name }))} values={filters.type ?? []} onChange={(type) => set({ type })} />}
        <MultiPick label="Tag" options={tags.map((t) => ({ value: t, label: t }))} values={filters.tag ?? []} onChange={(tag) => set({ tag })} />
        <MultiPick label="Canon" options={canons.map((c) => ({ value: c, label: c }))} values={filters.canon ?? []} onChange={(canon) => set({ canon: canon as Canon[] })} />
        {linksTo ? <Button size="sm" className="border-brass" onClick={() => set({ linksTo: undefined })}>Linked with {linksTo.title}<XIcon aria-label="Remove" className="size-3" /></Button> : <Button size="sm" onClick={() => setOpen("links")}>Linked with</Button>}
        {any && <><Button size="sm" look="quiet" onClick={() => { setQ(""); clearTimeout(timer.current); go({ sort: filters.sort }); }}>Clear</Button><Button size="sm" look="quiet" onClick={() => setOpen("save")}><BookmarkSimpleIcon aria-hidden className="size-4" />Save view</Button></>}
        <div className="ml-auto w-menu max-md:ml-0"><Select aria-label="Sort" value={filters.sort ?? (filters.q ? "best" : "recent")} onValueChange={(v) => set({ sort: v === "best" ? undefined : (v as ViewFilters["sort"]) })} options={[...(filters.q ? [{ value: "best", label: "Best match" }] : []), { value: "recent", label: "Recently edited" }, { value: "title", label: "Name" }]} /></div>
      </div>
      <PagePicker open={open === "links"} onOpenChange={(o) => setOpen(o ? "links" : "")} title="Show pages linked with…" canCreate={false} onPick={(p) => set({ linksTo: p.id })} />
      <Dialog open={open === "save"} onOpenChange={(o) => setOpen(o ? "save" : "")} title="Save this view">
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label="Name">{(c) => <Input {...c} autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Checkbox label="Pin it to the sidebar" checked={pin} onCheckedChange={(v) => setPin(v === true)} />
          <Button type="submit" look="primary" disabled={!name.trim()} className="justify-self-end">Save view</Button>
        </form>
      </Dialog>
    </div>
  );
}
