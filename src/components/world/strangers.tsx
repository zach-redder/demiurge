"use client";

import { useState } from "react";
import { ArrowsClockwiseIcon } from "@phosphor-icons/react/dist/ssr";
import { Question } from "@/components/assistant/panel";
import { Button } from "@/components/ui/button";
import { EntryCard } from "@/components/ui/entry";
import { useToast } from "@/components/ui/toast";
import { call, messageOf } from "@/lib/api";
import { random } from "@/lib/names";
import { useWorld, type Brief } from "./context";

const asks = [(a: string, b: string) => `What connects ${a} and ${b}?`, (a: string, b: string) => `How would ${a} change if ${b} were gone?`, (a: string, b: string) => `What does ${a} owe to ${b}?`, (a: string, b: string) => `Where could ${a} and ${b} meet?`, (a: string, b: string) => `What do ${a} and ${b} both fear, want or hide?`];
/** Two pages with nothing between them, and a question that might change that. */
export function Strangers({ first }: { first: [Brief, Brief] }) {
  const { lookOf } = useWorld(), toast = useToast(), [pair, setPair] = useState(first), [busy, setBusy] = useState(false), [a, b] = pair;
  const next = async () => { setBusy(true); try { const r = await call<{ pair: [Brief, Brief] | null }>(`/api/pair?seed=${crypto.randomUUID()}`); if (r.pair) setPair(r.pair); } catch (e) { toast({ title: "That didn’t load", description: messageOf(e), error: true }); } finally { setBusy(false); } };
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="grid content-start gap-3">{pair.map((p) => <EntryCard key={p.id} href={`/e/${p.id}`} title={p.title} type={lookOf(p)} summary={p.summary} canon={p.canon} />)}<Button size="sm" look="quiet" className="justify-self-start" loading={busy} onClick={() => void next()}><ArrowsClockwiseIcon aria-hidden className="size-4" />Two others</Button></div>
      <Question key={`${a.id}${b.id}`} links={[a.id, b.id]} make={(seed) => { const r = random(seed); return asks[Math.floor(r() * asks.length)](a.title, b.title); }} onKept={() => void next()} />
    </div>
  );
}
