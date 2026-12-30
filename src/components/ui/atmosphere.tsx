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
    return { x: (r() * 1200).toFixed(1), y: (r() * 600).toFixed(1), size: (0.4 + depth ** 4 * 1.2).toFixed(2), light: (0.15 + depth ** 2 * 0.5).toFixed(2) };
  });
  return (
    <svg aria-hidden viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" className={cx("pointer-events-none absolute inset-0 size-full text-text", className)}>
      {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.size} fill="currentColor" opacity={s.light} />)}
    </svg>
  );
}
