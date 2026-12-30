/** Packs bars into as few rows as possible without any touching. Input order decides ties. */
export function pack<T extends { from: number; to: number }>(items: T[], gap = 0): (T & { row: number })[] {
  const ends: number[] = [];
  return [...items].sort((a, b) => a.from - b.from || b.to - a.to).map((i) => {
    let row = ends.findIndex((e) => e + gap <= i.from);
    if (row < 0) row = ends.length;
    ends[row] = i.to;
    return { ...i, row };
  });
}
/** Round steps for a ruler, so marks stand at least `apart` pixels from each other. */
export function rulerStep(perYear: number, apart: number) {
  const least = apart / perYear;
  for (let ten = 1; ; ten *= 10) for (const s of [1, 2, 5]) if (s * ten >= least) return s * ten;
}
