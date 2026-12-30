"use client";

import { FileIcon, FolderIcon } from "@phosphor-icons/react/dist/ssr";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/content";
import { Checkbox, RadioGroup } from "@/components/ui/inputs";
import { Select } from "@/components/ui/pickers";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/ui/when";
import { call, messageOf } from "@/lib/api";
import { standsAlone } from "@/lib/work";
import { undoImportBatch } from "@/server/actions/entries";
import type { Choices, Preview } from "@/server/world/import";
import { useWorld } from "./context";

type Split = "auto" | "files" | "sections";
type Past = { id: string; source: string; entryCount: number; createdAt: Date };
const pathOf = (f: File) => f.webkitRelativePath || f.name;

/** Files are read and shown first. Nothing is made until you say so, and each import can be undone as one. */
export function ImportTool({ past }: { past: Past[] }) {
  const { types, key } = useWorld(), router = useRouter(), toast = useToast(), one = useRef<HTMLInputElement>(null), folder = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]), [split, setSplit] = useState<Split>("auto"), [preview, setPreview] = useState<Preview | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [typeId, setType] = useState(key("brainstorm")?.id ?? types[0]?.id ?? ""), [skip, setSkip] = useState<Set<string>>(new Set()), [own, setOwn] = useState<Record<string, string>>({}), [stubs, setStubs] = useState(true);
  const options = types.filter((t) => standsAlone(t)).map((t) => ({ value: t.id, label: t.name }));
  const form = (list: File[], how: Split) => { const f = new FormData(); for (const x of list) { f.append("file", x); f.append("path", pathOf(x)); } f.append("split", how); return f; };
  const look = async (list: File[], how: Split) => {
    const chosen = list.filter((f) => !pathOf(f).split("/").some((p) => p.startsWith(".")));
    if (!chosen.length) return;
    setFiles(chosen); setBusy(true); setError("");
    try {
      const p = await call<Preview>("/api/import", { method: "POST", body: form(chosen, how) });
      setPreview(p); setOwn({});
      // Likely duplicates start unticked: bringing one in twice is worse than ticking a box.
      setSkip(new Set([...p.items.filter((i) => i.duplicate).map((i) => i.key), ...p.files.filter((f) => f.duplicate).map((f) => f.path)]));
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  const stop = () => { setPreview(null); setFiles([]); setError(""); };
  const commit = async () => {
    if (!preview) return;
    setBusy(true); setError("");
    const top = pathOf(files[0]).split("/"), choices: Choices = { source: files.length === 1 || top.length > 1 ? top[0] : `${files.length} files`, typeId, include: Object.fromEntries(preview.items.filter((i) => !skip.has(i.key)).map((i) => [i.key, own[i.key] ?? i.typeId])), files: preview.files.filter((f) => !skip.has(f.path)).map((f) => f.path), stubs };
    const body = form(files, split); body.append("choices", JSON.stringify(choices));
    try { const r = await call<{ count: number; first: string | null }>("/api/import", { method: "POST", body }); stop(); toast({ title: r.count === 1 ? "1 page imported" : `${r.count} pages imported` }); if (r.first) router.push(`/e/${r.first}`); else router.refresh(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  const toggle = (k: string, on: boolean) => setSkip((s) => { const n = new Set(s); if (on) n.delete(k); else n.add(k); return n; });
  const count = preview ? preview.items.filter((i) => !skip.has(i.key)).length + preview.files.filter((f) => !skip.has(f.path)).length : 0;
  return (
    <section aria-labelledby="import" className="grid gap-6">
      <div><h2 id="import" className="font-display text-section font-semibold">Import your own files</h2><p className="mt-2 max-w-measure text-ui text-muted">Word documents, Markdown files, a folder of notes such as an Obsidian vault, pictures and sounds, or a zip of any of them. You’ll see what each becomes before anything is made.</p></div>
      <input ref={one} type="file" hidden multiple accept=".docx,.md,.markdown,.txt,.zip,image/*,audio/*" aria-label="Files to import" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void look(l, split); }} />
      <input ref={folder} type="file" hidden multiple aria-label="Folder to import" {...{ webkitdirectory: "" }} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; void look(l, split); }} />
      {error && <div role="alert"><Callout accent="ember" icon="shield" title="The import stopped">{error} Nothing was added.</Callout></div>}
      {!preview ? <div className="flex flex-wrap gap-2"><Button look="primary" loading={busy} onClick={() => one.current?.click()}><FileIcon aria-hidden className="size-4" />Choose files</Button><Button disabled={busy} onClick={() => folder.current?.click()}><FolderIcon aria-hidden className="size-4" />Choose a folder</Button></div> : (
        <div className="grid gap-6 rounded-card border bg-panel p-4 shadow-lit md:p-6">
          <div className="grid gap-6 md:grid-cols-2">
            <div><p className="mb-1 text-ui-sm font-medium">Long documents</p><RadioGroup label="Long documents" value={split} disabled={busy} onValueChange={(v) => { setSplit(v as Split); void look(files, v as Split); }} options={[{ value: "auto", label: "Split when they have several main headings" }, { value: "sections", label: "Always make a page for each section" }, { value: "files", label: "Keep each file as one page" }]} /></div>
            <div className="grid content-start gap-2"><p className="text-ui-sm font-medium">Pages with no obvious type become</p><Select aria-label="Type for the rest" value={typeId} onValueChange={setType} options={options} />{preview.missing.length > 0 && <Checkbox label={`Make stubs for ${preview.missing.length} linked ${preview.missing.length === 1 ? "name" : "names"} without a page`} checked={stubs} onCheckedChange={(v) => setStubs(v === true)} />}</div>
          </div>
          {preview.items.length > 0 && <div role="region" aria-label="Pages to import" tabIndex={0} className="max-h-graph overflow-auto rounded-card border"><table className="w-full text-left text-ui-sm"><thead className="bg-raised text-muted"><tr>{["Page", "Words", "Becomes"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-medium">{h}</th>)}</tr></thead><tbody>
            {preview.items.map((i) => <tr key={i.key} className="border-t"><td className="px-3 py-1"><Checkbox label={i.title} checked={!skip.has(i.key)} onCheckedChange={(v) => toggle(i.key, v === true)} />{i.duplicate && <p className="pb-1 pl-8 text-ui-xs text-ember">Looks like {i.duplicate.title}, which {i.duplicate.id ? "you already have" : "is also in these files"}</p>}</td><td className="px-3 py-1 tabular-nums text-muted">{i.words.toLocaleString("en")}</td><td className="min-w-menu px-3 py-1"><Select aria-label={`Type for ${i.title}`} value={own[i.key] ?? i.typeId ?? typeId} onValueChange={(v) => setOwn((o) => ({ ...o, [i.key]: v }))} options={options} /></td></tr>)}
          </tbody></table></div>}
          {preview.files.length > 0 && <div><h3 className="text-ui-sm font-medium">Files for the library</h3>{preview.files.map((f) => <Checkbox key={f.path} label={f.duplicate ? `${f.name} (you already have a file with this name)` : f.name} checked={!skip.has(f.path)} onCheckedChange={(v) => toggle(f.path, v === true)} />)}</div>}
          {preview.problems.length > 0 && <Callout accent="ember" icon="question" title="These can’t be imported"><ul>{preview.problems.map((p) => <li key={p.path}>{p.path}: {p.reason}</li>)}</ul></Callout>}
          <div className="flex flex-wrap justify-end gap-3"><Button look="quiet" disabled={busy} onClick={stop}>Cancel</Button><Button look="primary" loading={busy} disabled={!count} onClick={() => void commit()}>Import {count} {count === 1 ? "item" : "items"}</Button></div>
        </div>
      )}
      {past.length > 0 && <div><h3 className="text-ui-sm font-medium text-muted">Past imports</h3><ul className="mt-2 rounded-card border bg-panel shadow-lit">{past.map((p) => <li key={p.id} className="flex flex-wrap items-center gap-3 border-b px-4 py-2 text-ui-sm last:border-b-0"><span className="min-w-0 grow truncate">{p.source}<span className="ml-2 text-ui-xs text-faint">{p.entryCount} {p.entryCount === 1 ? "page" : "pages"}, <When date={p.createdAt} /></span></span><Button size="sm" look="quiet" onClick={() => undoImportBatch(p.id).then((n) => toast({ title: `${n} ${n === 1 ? "page" : "pages"} moved to the trash` }), (e) => toast({ title: "The import wasn’t undone", description: messageOf(e), error: true }))}>Undo</Button></li>)}</ul></div>}
    </section>
  );
}
