"use client";

import { Tooltip } from "@/components/ui/overlays";
import { FieldValue, type Value } from "@/components/entry/fields";
import { useWorld } from "@/components/world/context";
import { localDay } from "@/lib/autosave";
import { pace, recentDays, streak } from "@/lib/progress";
import { childrenOf, wordsIn } from "@/lib/work-state";
import { useFacts, useWork } from "./context";
import { Target } from "./manuscript";

const human = (day: string) => new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(new Date(`${day}T12:00:00`));

/** How much there is, how much was written each day, and what's left. */
export function ProgressView() {
  const { store, s, root } = useWork(), { typeOf } = useWorld(), { number, text, title } = useFacts(), today = localDay();
  const words = wordsIn(s, root.id) - root.words, target = number(root, "word_target"), daily = number(root, "daily_target"), wrote = s.days.find((d) => d.day === today)?.words ?? 0, days = recentDays(s.days, today), top = Math.max(daily, 1, ...days.map((d) => d.words)), run = streak(s.days, today);
  const plan = pace({ words, target, deadline: text(root, "deadline") || null, today, wroteToday: wrote }), fields = (typeOf(root.typeId)?.fields ?? []).filter((f) => ["word_target", "daily_target", "deadline"].includes(f.key ?? ""));
  const chapters = childrenOf(s, root.id, ["chapter", "season"]);
  return (
    <div className="mx-auto grid max-w-page gap-12 @split:grid-cols-3">
      <div className="grid content-start gap-12 @split:col-span-2">
        <section aria-labelledby="sofar"><h2 id="sofar" className="mb-3 font-display text-section font-semibold">So far</h2><p className="mb-3 font-reading text-title font-semibold tabular-nums">{words.toLocaleString()} words</p>{target > 0 && <Target words={words} target={target} />}
          {plan && <p className="mt-3 max-w-measure text-ui-sm text-muted">{plan.late ? `The finish date has passed with ${plan.words.toLocaleString()} words to go.` : `${plan.perDay.toLocaleString()} words a day finishes it in time, over ${plan.days} ${plan.days === 1 ? "day" : "days"}.`}</p>}
        </section>
        <section aria-labelledby="days">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3"><h2 id="days" className="font-display text-section font-semibold">The last 30 days</h2><p className="text-ui-sm text-muted">{wrote.toLocaleString()} today{daily ? ` of ${daily.toLocaleString()}` : ""}{run > 1 ? `, ${run} days in a row` : ""}</p></div>
          <div className="relative">
            <ul className="flex h-titlecard items-end gap-1 border-b">{days.map((d) => <li key={d.day} className="flex h-full grow items-end"><Tooltip label={`${human(d.day)}: ${d.words.toLocaleString()} words`}><button type="button" aria-label={`${human(d.day)}: ${d.words.toLocaleString()} words`} className="flex h-full w-full items-end rounded-t-control"><span className={d.words > 0 ? (daily && d.words >= daily ? "w-full rounded-t-control bg-brass" : "w-full rounded-t-control bg-pale") : "h-px w-full bg-control"} style={d.words > 0 ? { height: `${Math.max(2, (d.words / top) * 100)}%` } : undefined} /></button></Tooltip></li>)}</ul>
            {daily > 0 && <div aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-brass" style={{ bottom: `${(daily / top) * 100}%` }} />}
          </div>
          <p className="mt-2 flex justify-between text-ui-xs text-faint"><span>{human(days[0].day)}</span><span>Today</span></p>
          <details className="mt-2 text-ui-sm"><summary className="cursor-pointer text-muted">As a table</summary><table className="mt-2 tabular-nums"><thead><tr className="text-left text-muted"><th className="pr-8 font-medium">Day</th><th className="font-medium">Words</th></tr></thead><tbody>{days.filter((d) => d.words).reverse().map((d) => <tr key={d.day}><td className="pr-8">{human(d.day)}</td><td className="text-right">{d.words.toLocaleString()}</td></tr>)}</tbody></table></details>
          {daily > 0 && <p className="mt-1 text-ui-xs text-muted">The dashed line is your daily target. Days that reached it are brass.</p>}
        </section>
        {chapters.length > 0 && <section aria-labelledby="parts"><h2 id="parts" className="mb-3 font-display text-section font-semibold">By part</h2><ul className="grid gap-3">{chapters.map((c) => <li key={c.id} className="grid gap-1 text-ui-sm @palette:grid-cols-2 @palette:items-center"><span className="truncate">{title(c)}</span><Target words={wordsIn(s, c.id)} target={number(c, "word_target")} label={`Words in ${title(c)}`} /></li>)}</ul></section>}
      </div>
      <section aria-labelledby="targets" className="self-start rounded-card border bg-panel px-4 py-3 shadow-lit"><h2 id="targets" className="mb-2 text-ui-sm font-medium">Targets</h2><dl>{fields.map((f) => <div key={f.id} className="grid grid-cols-2 items-center gap-3 border-b py-2 text-ui-sm last:border-b-0"><dt className="text-muted">{f.label}</dt><dd><FieldValue field={f} value={root.fields[f.id] as Value | undefined} onChange={(v) => store.save(root.id, { fields: { [f.id]: v } })} /></dd></div>)}</dl></section>
    </div>
  );
}
