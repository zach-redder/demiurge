"use client";

import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, RadioGroup, Textarea } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { useWorld } from "@/components/world/context";
import { PagePicker } from "@/components/world/page-picker";
import { messageOf } from "@/lib/api";
import { revealBeats, threadBeats, type BeatKind } from "@/lib/story";
import { createBeat } from "@/server/actions/stories";
import type { WorkPart } from "@/server/world/work";
import { useFacts, useWork } from "./context";

/** Says what a thread or a secret does in this part. The timelines read the same beat. */
export function AddBeat({ part, source: known }: { part: WorkPart; /** Already chosen, as in a row of the arc board */ source?: { id: string; title: string; typeId: string } }) {
  const { store } = useWork(), { key, typeOf } = useWorld(), { title } = useFacts(), types = ["thread", "reveal"].flatMap((k) => key(k)?.id ?? []);
  const [picking, setPicking] = useState(false), [source, setSource] = useState<{ id: string; title: string; typeId?: string } | null>(null), [kind, setKind] = useState<BeatKind>("setup"), [note, setNote] = useState(""), [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  const secret = typeOf(source?.typeId ?? "")?.key === "reveal", kinds = secret ? revealBeats : threadBeats;
  const pick = async (e: { id: string; title: string; typeId?: string }) => {
    const typeId = e.typeId ?? ((await fetch(`/api/entries/${e.id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as { typeId?: string } | null)?.typeId;
    setSource({ ...e, typeId }); setKind(typeOf(typeId ?? "")?.key === "reveal" ? "hint" : "setup"); setNote(""); setState({});
  };
  const save = async () => { if (!source) return; setState({ busy: true }); try { await store.flush(); await createBeat(source.id, { pieceId: part.id, kind, spot: "", note: note.trim() }); await store.reload(); setSource(null); setState({}); } catch (e) { setState({ error: messageOf(e) }); } };
  return (
    <>
      <Button data-edits size="sm" look="quiet" aria-label={known ? `Add a beat of ${known.title} to ${title(part)}` : undefined} onClick={() => (known ? void pick(known) : setPicking(true))}><PlusIcon aria-hidden className="size-4" />{known ? "Beat" : "Add a thread or secret"}</Button>
      <PagePicker open={picking} onOpenChange={setPicking} title="Thread or secret" filters={{ type: types }} createAs={types} onPick={(e) => void pick(e)} />
      <Dialog open={Boolean(source)} onOpenChange={(o) => { if (!o) setSource(null); }} title={source?.title ?? ""} description={`What it does in ${title(part)}`}>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <RadioGroup label="What happens" value={kind} onValueChange={(v) => setKind(v as BeatKind)} options={Object.entries(kinds).map(([value, label]) => ({ value, label }))} className="flex flex-wrap gap-x-6" />
          <Field label="What the audience sees" error={state.error}>{(c) => <Textarea {...c} rows={3} maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
          <Button type="submit" look="primary" loading={state.busy} className="justify-self-end">Add</Button>
        </form>
      </Dialog>
    </>
  );
}
