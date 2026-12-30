/** A real-world date that can be rough: "2031", "2031-S2" (summer), "2031-06" or "2031-06-14". */
export type When = string;
export const seasons = ["Spring", "Summer", "Fall", "Winter"] as const;
export const whenPattern = /^\d{4}(?:-(?:S[1-4]|(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?))?$/;
export type Precision = "year" | "season" | "month" | "day";
export const precisionOf = (w: When): Precision => (w.length === 4 ? "year" : w[5] === "S" ? "season" : w.length === 7 ? "month" : "day");
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const utc = (y: number, m: number, d = 1) => Date.UTC(y, m, d);
/** First moment and the moment after the last, in UTC. Winter ends the year it is written with. */
export function whenRange(w: When): [number, number] {
  const y = Number(w.slice(0, 4));
  switch (precisionOf(w)) {
    case "year": return [utc(y, 0), utc(y + 1, 0)];
    case "season": { const s = Number(w[6]); return [utc(y, s * 3 - 1), s === 4 ? utc(y + 1, 0) : utc(y, s * 3 + 2)]; }
    case "month": { const m = Number(w.slice(5)) - 1; return [utc(y, m), utc(y, m + 1)]; }
    default: { const m = Number(w.slice(5, 7)) - 1, d = Number(w.slice(8)); return [utc(y, m, d), utc(y, m, d + 1)]; }
  }
}
export const isWhen = (v: unknown): v is When => {
  if (typeof v !== "string" || !whenPattern.test(v)) return false;
  return precisionOf(v) !== "day" || new Date(whenRange(v)[0]).toISOString().slice(0, 10) === v;
};
/** Where a rough date stands on a line: the middle of what it covers. */
export const whenMiddle = (w: When) => { const [a, b] = whenRange(w); return (a + b) / 2; };
/** Release order: by where each stands on the line, the more exact date first. */
export const compareWhen = (a: When, b: When) => { const [a0, a1] = whenRange(a), [b0, b1] = whenRange(b); return a0 + a1 - b0 - b1 || a1 - a0 - (b1 - b0); };

/** The date at a moment, no more exact than asked. */
export function whenAt(t: number, precision: Precision): When {
  const d = new Date(t), y = String(d.getUTCFullYear()).padStart(4, "0"), m = d.getUTCMonth();
  if (precision === "year") return y;
  // January and February belong to the spring that follows them, so a season never leaves its own year
  if (precision === "season") return `${y}-S${m < 5 ? 1 : m < 8 ? 2 : m < 11 ? 3 : 4}`;
  return `${y}-${String(m + 1).padStart(2, "0")}${precision === "day" ? `-${String(d.getUTCDate()).padStart(2, "0")}` : ""}`;
}
export function formatWhen(w: When): string {
  const y = w.slice(0, 4);
  switch (precisionOf(w)) {
    case "year": return y;
    case "season": return `${seasons[Number(w[6]) - 1]} ${y}`;
    case "month": return `${months[Number(w.slice(5)) - 1]} ${y}`;
    default: return `${Number(w.slice(8))} ${months[Number(w.slice(5, 7)) - 1]} ${y}`;
  }
}
/** Whether something is out by a moment. A rough date counts once all of it has passed. */
export const isOut = (w: When | null | undefined, at: number) => Boolean(w && whenRange(w)[1] <= at);
