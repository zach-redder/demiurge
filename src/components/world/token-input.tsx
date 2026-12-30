"use client";

import { XIcon } from "@phosphor-icons/react/dist/ssr";
import { usePresenting } from "@/components/world/presenting";
import { useId, useState } from "react";

/** A short list of words, such as tags or other names. Enter or a comma adds one. */
export function TokenInput({ label, values, onChange, placeholder, suggestions = [], comma = true }: {
  label: string; values: string[]; onChange: (v: string[]) => void; placeholder: string; suggestions?: string[]; comma?: boolean;
}) {
  const [text, setText] = useState(""), list = useId(), fixed = usePresenting();
  const add = (raw: string) => {
    const fresh = (comma ? raw.split(",") : [raw]).map((s) => s.trim()).filter((s, i, all) => s && all.indexOf(s) === i && !values.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (fresh.length) onChange([...values, ...fresh]);
    setText("");
  };
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {values.map((v) => (
        <span key={v} className="inline-flex h-6 max-w-full items-center rounded-full border border-line bg-raised pl-2 text-ui-xs text-muted in-data-presenting:pr-2">
          <span className="truncate">{v}</span>
          <button type="button" data-edits aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))} className="grid size-6 shrink-0 place-items-center rounded-full transition-colors hover:text-text"><XIcon aria-hidden className="size-3" /></button>
        </span>
      ))}
      <input
        data-edits aria-label={label} readOnly={fixed} list={suggestions.length ? list : undefined} value={text} placeholder={placeholder}
        onChange={(e) => (comma && e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter") { e.preventDefault(); add(text); }
          if (e.key === "Backspace" && !text && values.length) onChange(values.slice(0, -1));
        }}
        onBlur={() => add(text)}
        className="h-6 min-w-24 grow bg-transparent px-1 text-ui-xs max-md:h-touch"
      />
      {suggestions.length > 0 && <datalist id={list}>{suggestions.filter((s) => !values.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>}
    </div>
  );
}
