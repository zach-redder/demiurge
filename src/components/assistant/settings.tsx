"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, Input, RadioGroup } from "@/components/ui/inputs";
import { useToast } from "@/components/ui/toast";
import { call, messageOf } from "@/lib/api";
import { dollars, models, type AssistantStatus, type Model } from "@/lib/assistant";
import { useAssistant } from "./context";

type Told = AssistantStatus & { uses: { job: string; n: number; cost: number }[] };
const jobs: Record<string, string> = { spelling: "Spelling and grammar", memory: "Remembering scenes", check: "Close reading", ask: "Questions", summary: "Summaries", ideas: "Ideas", pages: "New pages", names: "Names" };

/** Which model reads, how much it may spend, and what it has spent so far. */
export function AssistantSettings() {
  const { desk } = useAssistant(), toast = useToast(), [told, setTold] = useState<Told | null>(null), [limit, setLimit] = useState(""), [failed, setFailed] = useState(false), [turn, setTurn] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    call<Told>("/api/assistant/status", { signal: stop.signal }).then((t) => { setTold(t); setLimit(String(t.limit)); setFailed(false); }, () => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [turn]);
  if (failed) return <ErrorState title="The assistant’s settings didn’t load" action={<Button onClick={() => setTurn((x) => x + 1)}>Try again</Button>}>Check your connection, then try again.</ErrorState>;
  if (!told) return <Skeleton className="h-list" />;
  const save = async (p: { model?: Model; limit?: number }) => { try { const s = await call<AssistantStatus>("/api/assistant/settings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) }); setTold({ ...told, ...s }); desk.setStatus(s); toast({ title: "Saved" }); } catch (e) { toast({ title: "That wasn’t saved", description: messageOf(e), error: true }); } };
  const amount = Number(limit), bad = !limit.trim() || !Number.isFinite(amount) || amount < 0 || amount > 1000;
  return (
    <div className="grid max-w-measure gap-8">
      <section className="grid gap-2 text-ui-sm">
        <h2 className="font-display text-section font-semibold">{told.ready ? "Claude is connected" : "Claude isn’t connected yet"}</h2>
        {!told.ready && <><p>The editor, questions and ideas use Claude through your own Anthropic account, so you pay only for what you use.</p>
          <ol className="grid list-decimal gap-1 pl-6"><li>Make an API key in the Claude Console, at platform.claude.com, and add a little credit there.</li><li>On this computer, put <code>ANTHROPIC_API_KEY=your key</code> in the file <code>.env.local</code>. For the hosted site, add it to the project’s environment variables instead.</li><li>Start the site again.</li></ol></>}
        <p className="text-muted">It reads only what a question or check needs, never changes a page by itself, and keeps no copy of your key here. Anthropic keeps what’s sent to Opus 5.6 for 30 days.</p>
      </section>
      <section className="grid gap-3"><h2 className="font-display text-section font-semibold">Which model reads</h2>
        <RadioGroup label="Model" value={told.model} onValueChange={(v) => void save({ model: v as Model })} options={Object.entries(models).map(([value, m]) => ({ value, label: `${m.name}. ${m.about}, at $${m.in} per million tokens read and $${m.out} written` }))} />
        <p className="text-ui-sm text-muted">Spelling and scene memories always use Haiku 5.5, which costs a small fraction of either.</p></section>
      <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!bad) void save({ limit: amount }); }}>
        <Field label="Most to spend in a month, in dollars" help="Once it’s reached, nothing more is sent until next month." error={bad ? "Enter an amount from 0 to 1000." : undefined}>{(c) => <Input {...c} inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} />}</Field>
        <Button type="submit" className="justify-self-start" disabled={bad || amount === told.limit}>Save limit</Button>
      </form>
      <section><h2 className="mb-3 font-display text-section font-semibold">Spent this month</h2>
        <p className="mb-3 text-ui-sm">{dollars(told.spent)} of ${told.limit}</p>
        {told.uses.length > 0 && <table className="w-full text-ui-sm"><thead><tr className="border-b text-left text-muted"><th className="py-2 font-medium">For</th><th className="py-2 text-right font-medium">Times</th><th className="py-2 text-right font-medium">Cost</th></tr></thead><tbody>{told.uses.map((u) => <tr key={u.job} className="border-b"><td className="py-2">{jobs[u.job] ?? u.job}</td><td className="py-2 text-right tabular-nums">{u.n}</td><td className="py-2 text-right tabular-nums">{dollars(u.cost)}</td></tr>)}</tbody></table>}
      </section>
    </div>
  );
}
