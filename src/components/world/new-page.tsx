"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/inputs";
import { Dialog } from "@/components/ui/overlays";
import { Combobox } from "@/components/ui/pickers";
import { messageOf } from "@/lib/api";
import { standsAlone } from "@/lib/work";
import { createPage } from "@/server/actions/entries";
import { useWorld } from "./context";
import { NameIdeas } from "./names-tool";

export function NewPageDialog({ start, onClose }: { start: { typeId?: string; title?: string }; onClose: () => void }) {
  const { types } = useWorld(), router = useRouter();
  const [typeId, setType] = useState(start.typeId ?? ""), [title, setTitle] = useState(start.title ?? ""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const make = async () => {
    if (!typeId) return setError("Choose what kind of page this is.");
    setBusy(true);
    try { const page = await createPage({ typeId, title: title.trim() }); onClose(); router.push(`/e/${page.id}`); } catch (e) { setError(messageOf(e)); setBusy(false); }
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }} title="New page">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void make(); }}>
        <Field label="Name">{(c) => <Input {...c} autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} />}</Field>
        <Field label="Type" error={error || undefined}>{(c) => <Combobox {...c} label="Type" placeholder="Choose a type" empty="No type has that name. Add one in Settings." value={typeId} onChange={(v) => { setType(v); setError(""); }} options={types.filter((t) => standsAlone(t)).map((t) => ({ value: t.id, label: t.name }))} />}</Field>
        {typeId && <NameIdeas typeId={typeId} onPick={setTitle} />}
        <Button type="submit" look="primary" loading={busy} className="justify-self-end">Create page</Button>
      </form>
    </Dialog>
  );
}
