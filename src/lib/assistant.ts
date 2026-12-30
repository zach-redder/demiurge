/** Which Claude models the owner can choose for reading and answering. Small, frequent jobs always use the small one. */
export const models = {
  "claude-opus-5-6": { name: "Claude Opus 5.6", about: "The most careful reader", in: 4, out: 20, cached: 0.2 },
  "claude-sonnet-5-6": { name: "Claude Sonnet 5.6", about: "About half the cost", in: 2, out: 10, cached: 0.1 },
} as const;
export type Model = keyof typeof models;
export const SMALL = "claude-haiku-5-5";
type Price = { in: number; out: number; cached: number };
/** Dollars for a million tokens. The small model costs more for very long requests. */
export const priceOf = (model: string, input = 0): Price => (model.startsWith(SMALL) ? (input > 100_000 ? { in: 0.5, out: 2.5, cached: 0.05 } : { in: 0.1, out: 0.5, cached: 0.01 }) : models[(Object.keys(models) as Model[]).find((m) => model.startsWith(m)) ?? "claude-opus-5-6"]);
export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number };
/** In millionths of a dollar, rounded up, so many tiny requests are never counted as free. */
export function costOf(model: string, t: Tokens) { const p = priceOf(model, t.input + t.cacheRead + t.cacheWrite); return Math.ceil(t.input * p.in + t.cacheWrite * p.in * 1.25 + t.cacheRead * p.cached + t.output * p.out); }
export const dollars = (millionths: number) => { const d = millionths / 1e6; return d === 0 ? "$0" : d < 0.01 ? "under 1¢" : d < 1 ? `${Math.round(d * 100)}¢` : `$${d.toFixed(2)}`; };
/** Roughly four letters to a token; enough to say what something is likely to cost. */
export const tokensIn = (letters: number) => Math.ceil(letters / 3.6);

export type AssistantSettings = { model: Model; /** Dollars a month */ limit: number };
export const firstSettings: AssistantSettings = { model: "claude-opus-5-6", limit: 10 };
export type AssistantStatus = AssistantSettings & { ready: boolean; /** In millionths of a dollar, this month */ spent: number };

/** One line of a streamed answer. */
export type AnswerEvent = { type: "text"; text: string } | { type: "step"; text: string } | { type: "page"; ref: string; id: string; title: string } | { type: "done"; cost: number } | { type: "error"; code: string; message: string };
export type Turn = { question: string; answer: string };

/** The start of a page's id. Short enough to write in an answer, long enough to mean one page. */
export const refOf = (id: string) => id.slice(0, 8);
export const refPattern = /\[\[([0-9a-f]{8})\]\]/g;
export type Proposed = { name: string; typeId: string; summary: string; quote: string };
export type Idea = { title: string; question: string; because: string; pages: { id: string; title: string }[] };
