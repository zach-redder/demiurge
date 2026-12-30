"use client";

import { Fragment, useState } from "react";
import { accents, spacePixels } from "@/lib/design-tokens";

const C = 300;
const at = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return { x: +(C + r * Math.cos(a)).toFixed(2), y: +(C + r * Math.sin(a)).toFixed(2) };
};
/** Orbits are the five largest steps of the spacing scale, drawn larger. */
const SCALE = 2.3;
const orbits = spacePixels.slice(-5).map((p) => p * SCALE);
const bodies = [
  { ...accents[0], orbit: 0, angle: 0, size: 19 },
  { ...accents[1], orbit: orbits[1], angle: 205, size: 8 },
  { ...accents[3], orbit: orbits[2], angle: 62, size: 11 },
  { ...accents[2], orbit: orbits[3], angle: -52, size: 14 },
  { ...accents[4], orbit: orbits[4], angle: 158, size: 17 },
];
const LIMB = 262;

/** The palette as an instrument: accents are the bodies, the spacing scale sets their orbits. */
export function Orrery({ decorative }: { decorative?: boolean }) {
  const [lit, setLit] = useState<string | null>(null);
  const shown = accents.find((a) => a.name === lit);
  return (
    <figure className="w-full" aria-hidden={decorative} inert={decorative}>
      <svg viewBox="0 0 600 600" className="w-full" role="group" aria-label="The five accent colors, drawn as bodies in orbit">
        <defs>
          <radialGradient id="starlight">
            <stop offset="0" stopColor="var(--color-brass)" stopOpacity="0.32" />
            <stop offset="0.35" stopColor="var(--color-brass)" stopOpacity="0.08" />
            <stop offset="1" stopColor="var(--color-brass)" stopOpacity="0" />
          </radialGradient>
          {bodies.map((b) => {
            // Lit on the side that faces the star
            const away = (b.angle * Math.PI) / 180, lean = b.orbit > 0 ? 0.32 : 0;
            const cx = (0.5 - lean * Math.cos(away)).toFixed(3), cy = (0.5 - lean * Math.sin(away)).toFixed(3);
            const color = `var(--color-${b.name})`;
            return (
              <Fragment key={b.name}>
                <radialGradient id={`body-${b.name}`} cx={cx} cy={cy} r="0.85">
                  <stop offset="0" stopColor={`color-mix(in srgb, ${color} 55%, white)`} />
                  <stop offset="0.35" stopColor={color} />
                  <stop offset="1" stopColor={b.orbit > 0 ? `color-mix(in srgb, ${color} 18%, var(--color-canvas))` : color} />
                </radialGradient>
                <radialGradient id={`air-${b.name}`}>
                  <stop offset="0.3" stopColor={color} stopOpacity="0.4" />
                  <stop offset="1" stopColor={color} stopOpacity="0" />
                </radialGradient>
              </Fragment>
            );
          })}
        </defs>
        <circle cx={C} cy={C} r={LIMB} fill="var(--color-canvas)" fillOpacity="0.5" />
        <circle cx={C} cy={C} r={LIMB} fill="url(#starlight)" />
        <g fill="none" stroke="var(--color-control)">
          <circle cx={C} cy={C} r={LIMB} strokeOpacity="0.9" />
          <circle cx={C} cy={C} r={LIMB + 22} strokeOpacity="0.45" />
          {Array.from({ length: 180 }, (_, i) => {
            const major = i % 15 === 0, mid = i % 5 === 0;
            const a = at(LIMB, i * 2), b = at(LIMB + (major ? 22 : mid ? 13 : 7), i * 2);
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeOpacity={major ? 1 : 0.6} />;
          })}
          {orbits.map((r) => <circle key={r} cx={C} cy={C} r={r} strokeOpacity="0.4" />)}
          {/* The offset ring an astrolabe uses for the year */}
          <circle cx={C + 34} cy={C - 46} r={176} strokeOpacity="0.5" strokeDasharray="1 7" strokeWidth="5" />
        </g>
        {bodies.map((b) => {
          const p = at(b.orbit, b.angle), tip = at(LIMB, b.angle);
          const on = lit === b.name, dim = lit !== null && !on;
          return (
            <g key={b.name} className="transition-opacity" style={{ opacity: dim ? 0.35 : 1 }}>
              {b.orbit > 0 && (
                <g pointerEvents="none" stroke={`var(--color-${b.name})`} strokeOpacity={on ? 0.9 : 0.3}>
                  <circle cx={C} cy={C} r={b.orbit} fill="none" />
                  <line x1={C} y1={C} x2={tip.x} y2={tip.y} />
                </g>
              )}
              <a
                href={`#color-${b.name}`}
                aria-label={`${b.name}: ${b.use}`}
                onMouseEnter={() => setLit(b.name)} onMouseLeave={() => setLit(null)}
                onFocus={() => setLit(b.name)} onBlur={() => setLit(null)}
                className="group outline-none"
              >
                <circle cx={p.x} cy={p.y} r="32" fill="transparent" />
                <circle cx={p.x} cy={p.y} r={b.size * (on ? 3.4 : 2.6)} fill={`url(#air-${b.name})`} />
                <circle cx={p.x} cy={p.y} r={b.size} fill={`url(#body-${b.name})`} />
                {b.name === "pale" && (
                  <path
                    d={`M${p.x - 31} ${p.y} A31 8 0 0 0 ${p.x + 31} ${p.y} A31 8 0 0 0 ${p.x + b.size} ${p.y - 6.5} M${p.x - 31} ${p.y} A31 8 0 0 1 ${p.x - b.size} ${p.y - 6.5}`}
                    transform={`rotate(-18 ${p.x} ${p.y})`} fill="none" stroke="var(--color-pale)" strokeWidth="2" strokeOpacity="0.7"
                  />
                )}
                <circle cx={p.x} cy={p.y} r={b.size + 11} fill="none" stroke="var(--color-brass)" strokeWidth="2" className="opacity-0 group-focus-visible:opacity-100" />
              </a>
            </g>
          );
        })}
      </svg>
      {!decorative && <figcaption aria-live="polite" className="mt-2 min-h-12 text-ui-sm text-muted">
        {shown ? <><span className="font-medium capitalize text-text">{shown.name}.</span> {shown.use}.</> : "Five accents in orbit, spaced by the same scale that spaces every page."}
      </figcaption>}
    </figure>
  );
}
