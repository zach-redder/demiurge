"use client";

import { useState } from "react";
import { ArchiveIcon, CopyIcon, DotsThreeIcon, PencilSimpleIcon, PushPinIcon, SidebarSimpleIcon, TrashIcon } from "@phosphor-icons/react/dist/ssr";
import { Button, IconButton, Kbd } from "@/components/ui/button";
import { CommandPalette } from "@/components/ui/command-palette";
import { EntrySummary } from "@/components/ui/entry";
import { Checkbox, Field, Input, RadioGroup, SearchInput, Switch, Textarea } from "@/components/ui/inputs";
import { SidebarItem } from "@/components/ui/nav";
import { Confirm, ContextMenu, Dialog, DialogClose, Drawer, HoverPreview, Menu, Popover, Tooltip, type MenuItem } from "@/components/ui/overlays";
import { Combobox, Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { sampleById, sampleEntries, sampleTypes } from "@/lib/sample-world";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-3 border-t py-4 md:grid-cols-4">
    <p className="pt-2 text-ui-sm text-muted">{label}</p>
    <div className="flex flex-wrap items-center gap-3 md:col-span-3">{children}</div>
  </div>
);

export function Actions() {
  const [pinned, setPinned] = useState(true);
  return (
    <div>
      {(["primary", "secondary", "quiet", "danger"] as const).map((look) => (
        <Row key={look} label={{ primary: "Primary, one per view", secondary: "Secondary", quiet: "Quiet", danger: "Danger" }[look]}>
          <Button look={look}>{look === "danger" ? "Move to trash" : "Create entry"}</Button>
          <Button look={look} size="sm">Small</Button>
          <Button look={look} loading>Creating</Button>
          <Button look={look} disabled>Disabled</Button>
        </Row>
      ))}
      <Row label="Icon buttons">
        <Tooltip label="Edit"><IconButton label="Edit"><PencilSimpleIcon /></IconButton></Tooltip>
        <Tooltip label={pinned ? "Unpin" : "Pin"}>
          <IconButton label="Pinned" aria-pressed={pinned} onClick={() => setPinned(!pinned)}><PushPinIcon weight={pinned ? "fill" : "regular"} /></IconButton>
        </Tooltip>
        <IconButton label="Unavailable" disabled><ArchiveIcon /></IconButton>
      </Row>
      <Row label="Shortcut hints"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></Row>
    </div>
  );
}

const typeOptions = Object.entries(sampleTypes).map(([value, t]) => ({ value, label: t.name }));
const entryOptions = sampleEntries.map((e) => ({ value: e.id, label: e.title }));

export function Inputs() {
  const [home, setHome] = useState("harrowmere");
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Field label="Title" help="You can change this at any time.">{(c) => <Input {...c} defaultValue="Ilse Varnholt" />}</Field>
      <Field label="Lifespan in years" error="Enter a number, such as 80.">{(c) => <Input {...c} defaultValue="eighty-ish" />}</Field>
      <Field label="Type">{(c) => <Select {...c} options={typeOptions} placeholder="Choose a type" />}</Field>
      <Field label="Homeworld">{(c) => <Combobox {...c} label="Homeworld" options={entryOptions} value={home} onChange={setHome} placeholder="Choose an entry" empty="No entry has that name." />}</Field>
      <Field label="Summary" help="One or two sentences, shown on cards and previews.">{(c) => <Textarea {...c} defaultValue={sampleById("ilse").summary} />}</Field>
      <div className="grid content-start gap-6">
        <Field label="Find an entry">{(c) => <SearchInput {...c} placeholder="Harrowmere" />}</Field>
        <Field label="Created">{(c) => <Input {...c} disabled defaultValue="Set automatically" />}</Field>
      </div>
      <div>
        <Checkbox label="Hide in presentation mode" defaultChecked />
        <Checkbox label="Pin to the sidebar" />
        <Checkbox label="Locked by its type" disabled />
        <Switch label="Show retired entries" defaultChecked />
      </div>
      <RadioGroup label="Reading direction" defaultValue="ltr" options={[{ value: "ltr", label: "Left to right" }, { value: "rtl", label: "Right to left" }, { value: "ttb", label: "Vertical scroll", disabled: true }]} />
    </div>
  );
}

export function Overlays() {
  const toast = useToast();
  const [palette, setPalette] = useState(false);
  const list: MenuItem[] = [
    { label: "Rename", icon: <PencilSimpleIcon />, keys: "F2", onSelect: () => toast({ title: "Rename chosen" }) },
    { label: "Copy link", icon: <CopyIcon />, onSelect: () => toast({ title: "Copy link chosen" }) },
    { label: "Archive", icon: <ArchiveIcon />, disabled: true },
    "divider",
    { label: "Move to trash", icon: <TrashIcon />, danger: true, onSelect: () => toast({ title: "Move to trash chosen" }) },
  ];
  const ilse = sampleById("ilse");
  return (
    <div>
      <Row label="Dialogs">
        <Dialog trigger={<Button>Open dialog</Button>} title="Rename Harrowmere" description="Links to it keep working."
          footer={<><DialogClose asChild><Button look="quiet">Cancel</Button></DialogClose><DialogClose asChild><Button look="primary">Rename</Button></DialogClose></>}>
          <Field label="New name">{(c) => <Input {...c} defaultValue="Harrowmere" />}</Field>
        </Dialog>
        <Confirm trigger={<Button look="danger">Move to trash</Button>} title="Move Ash Heron to the trash?" description="You can restore it for 30 days. Three entries link to it." action="Move to trash"
          onConfirm={() => toast({ title: "Moved to trash", action: { label: "Undo", onClick: () => toast({ title: "Restored" }) } })} />
      </Row>
      <Row label="Menus">
        <Menu trigger={<Button><DotsThreeIcon weight="bold" className="size-4" /> Open menu</Button>} list={list} />
        <ContextMenu list={list}><div tabIndex={0} className="grid h-control place-items-center rounded-control border border-dashed border-control px-4 text-ui-sm text-muted">Right-click here</div></ContextMenu>
        <Popover trigger={<Button>Open popover</Button>} aria-label="Filters">
          <p className="text-ui-sm font-medium">Show on the map</p>
          <Checkbox label="Moons" defaultChecked /><Checkbox label="Trade routes" />
        </Popover>
      </Row>
      <Row label="Drawers">
        <Drawer side="left" title="Sections" trigger={<Button><SidebarSimpleIcon className="size-4" /> From the left</Button>}><p className="p-4 text-ui-sm text-muted">On a phone, the sidebar lives here.</p></Drawer>
        <Drawer side="right" title="Links" trigger={<Button>From the right</Button>}><p className="p-4 text-ui-sm text-muted">On a phone, the right panel lives here.</p></Drawer>
      </Row>
      <Row label="Hover preview">
        <p className="font-reading text-prose">The kiln was left to{" "}
          <HoverPreview preview={<EntrySummary {...ilse} type={sampleTypes[ilse.type]} />}><a href="#together" className="rounded-control text-brass underline decoration-brass/40 underline-offset-4 hover:decoration-brass">Ilse Varnholt</a></HoverPreview>.
        </p>
      </Row>
      <Row label="Toasts">
        <Button onClick={() => toast({ title: "Entry created", description: "Harrowmere is in Worlds." })}>Success</Button>
        <Button onClick={() => toast({ title: "Couldn’t upload the image", description: "It’s larger than 20 MB. Try a smaller file.", error: true })}>Problem</Button>
      </Row>
      <Row label="Command palette">
        <Button onClick={() => setPalette(true)}>Open palette</Button>
        <CommandPalette open={palette} onOpenChange={setPalette} actions={sampleEntries.map((e) => ({ group: sampleTypes[e.type].name, label: e.title, icon: sampleTypes[e.type].icon, run: () => toast({ title: `Opened ${e.title}` }) }))} />
      </Row>
    </div>
  );
}

export const SidebarSample = () => (
  <div className="flex items-start gap-4">
    <div className="grid w-menu gap-1 rounded-card border bg-panel p-2">
      <SidebarItem href="#navigation" icon="house" label="Home" />
      <SidebarItem href="#navigation" icon="planet" label="Worlds" current />
      <SidebarItem href="#navigation" icon="user" label="Characters" />
    </div>
    <div className="grid w-rail gap-1 rounded-card border bg-panel p-2">
      <SidebarItem collapsed href="#navigation" icon="house" label="Home" />
      <SidebarItem collapsed href="#navigation" icon="planet" label="Worlds" current />
      <SidebarItem collapsed href="#navigation" icon="user" label="Characters" />
    </div>
  </div>
);
