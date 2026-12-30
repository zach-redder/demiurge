"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { accents, surfaces } from "@/lib/design-tokens";

const channel = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi + 0.05) / (lo + 0.05)).toFixed(1);
};

function useTokenValues() {
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    const names = [...accents, ...surfaces, { name: "text" }, { name: "muted" }, { name: "faint" }, { name: "danger" }].map((t) => t.name);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the stylesheet can only be read in the browser
    setValues(Object.fromEntries(names.map((n) => [n, style.getPropertyValue(`--color-${n}`).trim()])));
  }, []);
  return values;
}

export function Swatches() {
  const values = useTokenValues();
  const toast = useToast();
  const copy = async (name: string) => {
    try {
      await navigator.clipboard.writeText(`--color-${name}`);
      toast({ title: `Copied --color-${name}` });
    } catch {
      toast({ title: "Couldn’t copy", description: `Select and copy it by hand: --color-${name}`, error: true });
    }
  };
  return (
    <div className="grid gap-8">
      <div className="grid overflow-hidden rounded-card border md:grid-cols-4">
        {surfaces.map((s) => (
          <button key={s.name} type="button" onClick={() => copy(s.name)} className="p-4 text-left -outline-offset-2" style={{ background: `var(--color-${s.name})` }}>
            <span className="block pt-12 text-ui-sm font-medium capitalize">{s.name}</span>
            <span className="block text-ui-xs text-muted">{s.use}</span>
            <span className="mt-3 flex justify-between text-ui-xs tabular-nums text-faint">
              <span>{values[s.name]}</span>
              <span>{values.text && `Text ${contrast(values.text, values[s.name])}`}</span>
            </span>
          </button>
        ))}
      </div>
      <ul className="grid gap-px overflow-hidden rounded-card border bg-line">
        {accents.map((a) => (
          <li key={a.name} id={`color-${a.name}`} className="scroll-mt-16 bg-canvas">
            <button type="button" onClick={() => copy(a.name)} className="flex w-full items-stretch text-left -outline-offset-2 transition-colors hover:bg-panel">
              <span aria-hidden className="w-16 shrink-0 md:w-24" style={{ background: `var(--color-${a.name})` }} />
              <span className="grid grow gap-1 p-4 md:grid-cols-3 md:items-center">
                <span><span className="block text-ui font-medium capitalize">{a.name}</span><span className="text-ui-xs tabular-nums text-faint">{values[a.name]}</span></span>
                <span className="text-ui-sm text-muted">{a.use}</span>
                <span className="flex gap-1">
                  {surfaces.map((s) => (
                    <span key={s.name} title={`On ${s.name}`} className="grid h-8 grow place-items-center rounded-control border text-ui-xs tabular-nums" style={{ background: `var(--color-${s.name})`, color: `var(--color-${a.name})` }}>
                      {values[a.name] && contrast(values[a.name], values[s.name])}
                    </span>
                  ))}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="text-ui-sm text-muted">The numbers are contrast on each surface. Text needs 4.5 or more. Select any color to copy its name.</p>
    </div>
  );
}

const speeds = [
  { name: "Quick", token: "--t-quick", use: "Hover, focus and fades" },
  { name: "Panel", token: "--t-panel", use: "Menus and popovers" },
  { name: "Page", token: "--t-page", use: "Drawers and page changes" },
];
export function MotionDemo() {
  const track = useRef<HTMLDivElement>(null);
  const [far, setFar] = useState(false);
  return (
    <div ref={track} className="grid gap-4">
      {speeds.map((s) => (
        <div key={s.token} className="grid items-center gap-2 md:grid-cols-4">
          <div><p className="text-ui-sm font-medium">{s.name}</p><p className="text-ui-xs text-muted">{s.use}</p></div>
          <div className="relative h-8 md:col-span-3">
            <div className="engraved absolute inset-x-0 bottom-0" />
            <div className="absolute inset-0 transition-transform" style={{ transitionDuration: `var(${s.token})`, transform: far ? "translateX(calc(100% - var(--spacing-6)))" : "none" }}>
              <span className="mt-1 block size-4 rounded-full bg-brass" />
            </div>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => setFar((f) => !f)} className="h-control justify-self-start rounded-control border border-control bg-raised px-4 text-ui-sm font-medium transition-colors hover:bg-overlay">
        Play all three
      </button>
    </div>
  );
}
