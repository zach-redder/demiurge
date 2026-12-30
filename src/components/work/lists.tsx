"use client";

import { PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { QuietInput } from "@/components/entry/quiet";
import { Button, IconButton } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/inputs";
import { useWork } from "./context";
import { Pictures } from "./picks";

function Adder({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  return <form className="flex max-w-measure gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { onAdd(text.trim()); setText(""); } }}><Input aria-label={label} placeholder={label} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} /><Button data-edits type="submit" disabled={!text.trim()}><PlusIcon aria-hidden className="size-4" />Add</Button></form>;
}
/** Every title being weighed, the one that won, and pictures to go with it. */
export function TitlesAndThumbnails() {
  const { store, root } = useWork(), list = root.work.titles ?? [], save = (titles: typeof list) => store.save(root.id, { work: { titles } });
  return (
    <div className="mx-auto grid max-w-page gap-12">
      <section aria-labelledby="titles"><h2 id="titles" className="mb-3 font-display text-section font-semibold">Titles</h2>
        {list.length > 0 && <ul className="mb-3 max-w-measure">{list.map((t) => <li key={t.id} className="flex items-center gap-3 border-b py-1"><Checkbox label="" aria-label={`Use “${t.text}”`} checked={t.chosen} onCheckedChange={(on) => save(list.map((x) => ({ ...x, chosen: x.id === t.id ? on === true : false })))} /><QuietInput aria-label="Title option" value={t.text} maxLength={500} onChange={(e) => save(list.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))} className={t.chosen ? "font-medium text-brass" : undefined} /><span className="shrink-0 text-ui-xs tabular-nums text-faint">{t.text.length}</span><IconButton label={`Remove “${t.text}”`} onClick={() => save(list.filter((x) => x.id !== t.id))}><XIcon /></IconButton></li>)}</ul>}
        <Adder label="Another title" onAdd={(text) => save([...list, { id: crypto.randomUUID(), text, chosen: false }])} /></section>
      <section aria-labelledby="thumbs"><h2 id="thumbs" className="mb-3 font-display text-section font-semibold">Thumbnails</h2><Pictures sourceId={root.id} slot="thumbnail" words={{ title: "No thumbnails yet", empty: "Sketches, screenshots or finished images. Keep the ones you didn’t pick too.", note: "What it’s going for", add: "Add thumbnails" }} /></section>
    </div>
  );
}
const usual = ["Script is final", "Footage and sound are in", "Edit is locked", "Captions are checked", "Title and thumbnail are chosen", "Description and links are written", "Credits are right", "Scheduled"];
export function Checklist() {
  const { store, root } = useWork(), list = root.work.checklist ?? [], save = (checklist: typeof list) => store.save(root.id, { work: { checklist } }), left = list.filter((x) => !x.done).length;
  return (
    <div className="mx-auto max-w-measure"><h2 className="mb-1 font-display text-section font-semibold">Before it goes out</h2><p className="mb-4 text-ui-sm text-muted">{list.length ? (left ? `${left} of ${list.length} left` : "Everything’s done.") : "What has to be true before this is published."}</p>
      {list.length > 0 ? <ul className="mb-4">{list.map((t) => <li key={t.id} className="flex items-center gap-3 border-b py-1"><Checkbox label="" aria-label={t.text} checked={t.done} onCheckedChange={(on) => save(list.map((x) => (x.id === t.id ? { ...x, done: on === true } : x)))} /><QuietInput aria-label="Checklist item" value={t.text} maxLength={500} onChange={(e) => save(list.map((x) => (x.id === t.id ? { ...x, text: e.target.value } : x)))} className={t.done ? "text-muted line-through" : undefined} /><IconButton label={`Remove ${t.text}`} onClick={() => save(list.filter((x) => x.id !== t.id))}><XIcon /></IconButton></li>)}</ul>
        : <Button className="mb-4" onClick={() => save(usual.map((text) => ({ id: crypto.randomUUID(), text, done: false })))}>Start with the usual steps</Button>}
      <Adder label="Another step" onAdd={(text) => save([...list, { id: crypto.randomUUID(), text, done: false }])} /></div>
  );
}
