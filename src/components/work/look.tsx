"use client";

import { CopyIcon, PlusIcon, XIcon } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useEffect, useState } from "react";
import { QuietInput } from "@/components/entry/quiet";
import { Button, IconButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/inputs";
import { useWorld } from "@/components/world/context";
import { call } from "@/lib/api";
import { buildPrompt, type Look, type LookData } from "@/lib/prompt";
import { childrenOf } from "@/lib/work-state";
import type { WorkPart } from "@/server/world/work";
import { useFacts, useWork } from "./context";
import { useCopyPrompt } from "./copy-prompt";
import { PartFacts } from "./part-card";
import { PartNotice, PartText } from "./part-text";
import { Pictures } from "./picks";

const gray = `#${"8".repeat(6)}`;
function Palette({ part }: { part: WorkPart }) {
  const { store } = useWork(), list = part.work.palette ?? [], save = (palette: typeof list) => store.save(part.id, { work: { palette } });
  return (
    <div className="grid gap-3">
      {list.length > 0 && <ul className="grid gap-2 @palette:grid-cols-2">{list.map((c) => <li key={c.id} className="flex items-center gap-2">
        <input type="color" aria-label={`Color of ${c.name || "this swatch"}`} value={c.hex} onChange={(e) => save(list.map((x) => (x.id === c.id ? { ...x, hex: e.target.value } : x)))} className="size-touch shrink-0 cursor-pointer rounded-control border border-control bg-raised" />
        <div className="min-w-0 grow"><QuietInput aria-label="Name of this color" placeholder="Where it’s used" maxLength={120} value={c.name} onChange={(e) => save(list.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))} /><span className="text-ui-xs tabular-nums text-faint">{c.hex}</span></div>
        <IconButton label={`Remove ${c.name || c.hex}`} onClick={() => save(list.filter((x) => x.id !== c.id))}><XIcon /></IconButton></li>)}</ul>}
      {list.length < 60 && <Button data-edits size="sm" className="justify-self-start" onClick={() => save([...list, { id: crypto.randomUUID(), name: "", hex: list.at(-1)?.hex ?? gray }])}><PlusIcon aria-hidden className="size-4" />Add a color</Button>}
    </div>
  );
}
/** A style guide, or the reference sheet of one page, with the prompt it makes. */
export function LookView() {
  const { store, s, root } = useWork(), { typeOf } = useWorld(), { text } = useFacts(), copy = useCopyPrompt(), [ask, setAsk] = useState(""), [guide, setGuide] = useState<LookData["guide"] | "failed" | undefined>(undefined);
  const style = typeOf(root.typeId)?.layout === "style", part = style ? root : childrenOf(s, root.id, "reference_sheet")[0], slot = style ? "example" as const : "approved" as const;
  useEffect(() => { let on = true; if (!style) call<LookData>(`/api/prompt/${root.id}`).then((d) => { if (on) setGuide(d.guide); }, () => { if (on) setGuide("failed"); }); return () => { on = false; }; }, [style, root.id]);
  if (!part) return <EmptyState icon="palette" title="No reference sheet yet" action={<Button data-edits look="primary" onClick={() => store.add("reference_sheet", root.id, { title: "Reference sheet" })}><PlusIcon aria-hidden className="size-4" />Start the sheet</Button>}>Approved pictures, colors and the details an artist or an image tool has to get right about {root.title || "this page"}.</EmptyState>;
  const words = (key: string) => (typeOf(part.typeId)?.fields.find((f) => f.key === key)?.secret ? "" : text(part, key)), mine: Look = { features: words("features"), mood: words("mood"), lighting: words("lighting"), prompt: words("prompt"), avoid: words("avoid"), palette: part.work.palette ?? [], pictures: s.picks.flatMap((p) => (p.sourceId === part.id && p.slot === slot && p.file?.kind === "image" ? [p.file.id] : [])) };
  const prompt = buildPrompt({ title: style ? "" : root.title, summary: style ? "" : root.summary, ask, sheet: style ? null : mine, guide: style ? mine : guide && guide !== "failed" ? guide : null });
  return (
    <div className="grid items-start gap-8 @split:grid-cols-3">
      <div className="grid min-w-0 gap-12 @split:col-span-2">
        <section aria-labelledby="pictures"><h2 id="pictures" className="mb-3 font-display text-section font-semibold">{style ? "Examples" : "Approved pictures"}</h2>
          <Pictures wide sourceId={part.id} slot={slot} words={style ? { title: "No examples yet", empty: "Pictures that look the way this world should.", note: "What to take from it", add: "Add examples" } : { title: "Nothing approved yet", empty: "Add the pictures that got it right. New art should match these.", note: "What’s right about it", add: "Add pictures" }} /></section>
        <section aria-labelledby="palette"><h2 id="palette" className="mb-3 font-display text-section font-semibold">Colors</h2><Palette part={part} /></section>
        <section aria-labelledby="design-notes"><h2 id="design-notes" className="mb-3 font-display text-section font-semibold">Design notes</h2><PartNotice id={part.id} /><PartText key={part.id} id={part.id} label="Design notes" placeholder={style ? "Shapes, materials, how much detail, how people dress" : "How the design changed, and why"} className="max-w-measure" /></section>
      </div>
      <div className="grid min-w-0 gap-4">
        <PartFacts part={part} />
        <section aria-labelledby="prompt" className="grid gap-3 rounded-card border bg-panel p-4 shadow-lit"><h2 id="prompt" className="text-ui font-medium">Prompt</h2>
          <Input aria-label="What this picture is of" placeholder="What this picture is of" maxLength={1000} value={ask} onChange={(e) => setAsk(e.target.value)} />
          <p className="max-h-list select-text overflow-y-auto whitespace-pre-line rounded-control bg-raised p-3 text-ui-sm" tabIndex={0} role="region" aria-label="The whole prompt">{prompt || "Fill in the facts above and the prompt writes itself."}</p>
          <Button look="primary" disabled={!prompt || (!style && guide === undefined)} onClick={() => void copy(prompt, mine.pictures.length)}><CopyIcon aria-hidden className="size-4" />Copy prompt</Button>
          {!style && guide === null && <p className="text-ui-sm text-muted">There’s no style guide yet. Make one in the <Link href="/workshop" className="text-brass underline underline-offset-4">Workshop</Link> and every prompt will carry it.</p>}
          {guide === "failed" && <p role="alert" className="text-ui-sm text-danger">The style guide didn’t load, so this prompt is missing it. Open this again when you’re connected.</p>}
        </section>
      </div>
    </div>
  );
}
