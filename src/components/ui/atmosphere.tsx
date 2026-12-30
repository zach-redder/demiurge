import { cx } from "./cx";

export const EngravedRule = ({ className }: { className?: string }) => <div aria-hidden className={cx("engraved", className)} />;

/** Seeded so server and browser draw the same sky. */
function random(seed: number) {
  let s = seed + 0x6d2b79f5;
  return () => {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/** Faint and still. Only for home, sign-in and empty states, never behind reading or writing. */
export function Starfield({ className, seed = 7, count = 110 }: { className?: string; seed?: number; count?: number }) {
  const r = random(seed);
  const stars = Array.from({ length: count }, () => {
    const depth = r();
    return { x: (r() * 1200).toFixed(1), y: (r() * 600).toFixed(1), size: (0.4 + depth ** 4 * 1.2).toFixed(2), light: (0.15 + depth ** 2 * 0.6).toFixed(2), near: depth > 0.95 };
  }).filter((s) => !(+s.x > 100 && +s.x < 620 && +s.y > 150 && +s.y < 420)); // Openings put words here; a star between letters reads as punctuation
  return (
    <svg aria-hidden viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" className={cx("pointer-events-none absolute inset-0 size-full text-text max-md:opacity-40", className)}>
      <radialGradient id={`star-${seed}`}><stop stopColor="var(--color-pale)" stopOpacity="0.5" /><stop offset="1" stopColor="var(--color-pale)" stopOpacity="0" /></radialGradient>
      {stars.map((s, i) => (
        <g key={i} opacity={s.light}>
          {s.near && <circle cx={s.x} cy={s.y} r="8" fill={`url(#star-${seed})`} />}
          <circle cx={s.x} cy={s.y} r={s.size} fill="currentColor" />
        </g>
      ))}
    </svg>
  );
}

/** Stars over a nebula, fading into the page below. The parent needs `relative isolate`. */
export const Sky = ({ className, ...stars }: { className?: string; seed?: number; count?: number }) => (
  <div aria-hidden className={cx("nebula pointer-events-none absolute inset-0 -z-10 mask-b-from-60%", className)}>
    <Starfield {...stars} />
  </div>
);
