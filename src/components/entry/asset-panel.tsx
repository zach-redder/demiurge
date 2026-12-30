"use client";

import { CopyIcon } from "@phosphor-icons/react/dist/ssr";
import { useEffect, useRef, useState } from "react";
import { VideoFrame } from "@/components/editor/views";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/inputs";
import { Picture } from "@/components/ui/picture";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { EntryLink } from "@/components/world/entry-link";
import { PagePicker } from "@/components/world/page-picker";
import { useWorld } from "@/components/world/context";
import { fileUrl, messageOf } from "@/lib/api";
import { credits, type CreditKind } from "@/lib/world";
import { saveAssetCredits } from "@/server/actions/entries";
import type { AssetDetails } from "@/server/world/assets";

type Patch = Parameters<typeof saveAssetCredits>[1];
const size = (bytes: number) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** The file itself, who made it and where it's used. */
export function AssetPanel({ asset, title }: { asset: AssetDetails; title: string }) {
  const toast = useToast(), { key } = useWorld(), creatorType = key("creator")?.id;
  const [form, setForm] = useState({ credit: asset.credit, tool: asset.tool, prompt: asset.prompt, license: asset.license, madeOn: asset.madeOn }), [creator, setCreator] = useState<{ id: string; title: string } | null>(asset.creator), [picking, setPicking] = useState(false);
  const waiting = useRef<Patch>({}), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const send = () => {
    clearTimeout(timer.current);
    const patch = waiting.current;
    if (!Object.keys(patch).length) return;
    waiting.current = {};
    saveAssetCredits(asset.id, patch).catch((e) => { waiting.current = { ...patch, ...waiting.current }; toast({ title: "The credits weren’t saved", description: messageOf(e), error: true, action: { label: "Try again", onClick: send } }); });
  };
  const save = (patch: Patch) => { waiting.current = { ...waiting.current, ...patch }; clearTimeout(timer.current); timer.current = setTimeout(send, 700); };
  const set = (patch: Partial<typeof form>) => { setForm((f) => ({ ...f, ...patch })); save(patch); };
  const leave = useRef(send);
  useEffect(() => { leave.current = send; });
  useEffect(() => () => leave.current(), []);
  return (
    <section aria-label="File" className="grid gap-6">
      <div>
        {asset.kind === "image" && <a href={fileUrl(asset.id)} target="_blank" rel="noopener noreferrer"><Picture id={asset.id} alt={title} className="max-w-full rounded-card border" /></a>}
        {asset.kind === "audio" && <audio controls preload="metadata" src={fileUrl(asset.id)} aria-label={title} className="w-full" />}
        {asset.kind === "video" && asset.url && <VideoFrame url={asset.url} title={title} />}
        {asset.path && <p className="mt-2 text-ui-xs text-muted">{asset.filename}, {asset.width ? `${asset.width} × ${asset.height}, ` : ""}{size(asset.size ?? 0)}</p>}
      </div>
      <div className="grid gap-4 rounded-card border bg-panel p-4 shadow-lit">
        <h2 className="font-display text-section font-semibold">Credits</h2>
        <Field label="Who made it">{(c) => <Select {...c} value={form.credit} onValueChange={(v) => set({ credit: v as CreditKind })} options={Object.entries(credits).map(([value, label]) => ({ value, label }))} />}</Field>
        {form.credit === "ai" && <>
          <Field label="Tool and model">{(c) => <Input {...c} value={form.tool} onChange={(e) => set({ tool: e.target.value })} />}</Field>
          <Field label="Prompt">{(c) => <Textarea {...c} rows={4} value={form.prompt} onChange={(e) => set({ prompt: e.target.value })} />}</Field>
          {form.prompt && <Button size="sm" className="justify-self-start" onClick={() => navigator.clipboard.writeText(form.prompt).then(() => toast({ title: "Prompt copied" }), () => toast({ title: "The prompt wasn’t copied", description: "Select the text and copy it by hand.", error: true }))}><CopyIcon aria-hidden className="size-4" />Copy prompt</Button>}
        </>}
        {form.credit === "creator" && <>
          <Field label="Creator">{(c) => <Button {...c} onClick={() => setPicking(true)}>{creator?.title ?? "Choose a creator"}</Button>}</Field>
          <Field label="License">{(c) => <Input {...c} value={form.license} onChange={(e) => set({ license: e.target.value })} />}</Field>
          <PagePicker open={picking} onOpenChange={setPicking} title="Creator" filters={creatorType ? { type: [creatorType] } : {}} createAs={creatorType ? [creatorType] : undefined} onPick={(p) => { setCreator(p); save({ creatorId: p.id }); }} />
        </>}
        <Field label="Made on">{(c) => <Input {...c} placeholder="A date, a month or a year" value={form.madeOn} onChange={(e) => set({ madeOn: e.target.value })} />}</Field>
      </div>
      <div>
        <h2 className="text-ui-sm font-medium">Where it’s used</h2>
        {asset.usedIn.length ? <ul className="mt-2 grid gap-2 text-ui-sm">{asset.usedIn.map((e) => <li key={e.id}><EntryLink entry={e} /></li>)}</ul> : <p className="mt-2 text-ui-sm text-muted">No page uses this yet.</p>}
      </div>
    </section>
  );
}
