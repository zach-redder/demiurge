import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { costOf, firstSettings, models, SMALL, type AssistantSettings, type AssistantStatus, type Model } from "@/lib/assistant";
import { getWholeDb, isPresenting } from "@/server/db";
import { appSettings, assistantUses } from "@/server/db/schema";
import type { Tx } from "@/server/world/universe";

/** Something the owner should be told in plain words. It never carries what was sent. */
export class AssistantStop extends Error { constructor(readonly status: number, readonly code: string, message: string) { super(message); this.name = "AssistantStop"; } }
export type Job = "spelling" | "memory" | "check" | "ask" | "summary" | "ideas" | "pages" | "names";

const KEY = "assistant";
/** Only a key given to this site counts, so another sign-in on the same computer is never billed. */
export const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const settingsShape = z.strictObject({ model: z.enum(Object.keys(models) as [Model, ...Model[]]), limit: z.number().min(0).max(1000) });

export async function getSettings(db: Tx): Promise<AssistantSettings> {
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(and(eq(appSettings.key, KEY), isNull(appSettings.deletedAt))), known = settingsShape.safeParse(row?.value);
  return known.success ? known.data : firstSettings;
}
export const saveSettings = (db: Tx, value: AssistantSettings) => db.insert(appSettings).values({ key: KEY, value }).onConflictDoUpdate({ target: appSettings.key, targetWhere: sql`${appSettings.deletedAt} is null`, set: { value } });

export async function spentSince(db: Tx, from: Date) { const [r] = await db.select({ n: sql<string>`coalesce(sum(${assistantUses.cost}), 0)` }).from(assistantUses).where(gte(assistantUses.createdAt, from)); return Number(r.n); }
export const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
export async function statusOf(db: Tx): Promise<AssistantStatus> { const [s, spent] = await Promise.all([getSettings(db), spentSince(db, monthStart())]); return { ...s, spent, ready: hasKey() }; }
export const usesByJob = (db: Tx) => db.select({ job: assistantUses.job, n: sql<number>`count(*)::int`, cost: sql<number>`sum(${assistantUses.cost})::float8` }).from(assistantUses).where(gte(assistantUses.createdAt, monthStart())).groupBy(assistantUses.job).orderBy(sql`3 desc`);

const held = globalThis as { demiurgeClaude?: Anthropic };
const client = () => (held.demiurgeClaude ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 2, timeout: 280_000 }));

/** Refuses before anything is sent: without a key, or once the month's limit is reached. */
export async function allow(db: Tx) {
  if (!hasKey()) throw new AssistantStop(503, "NO_KEY", "The assistant needs an Anthropic API key. Settings says how to add one.");
  const s = await statusOf(db);
  if (s.spent >= s.limit * 1e6) throw new AssistantStop(402, "LIMIT", `This month’s limit of $${s.limit} is used up. You can raise it in Settings.`);
  return s;
}

type Usage = Pick<Anthropic.Beta.Messages.BetaUsage, "input_tokens" | "output_tokens" | "cache_read_input_tokens" | "cache_creation_input_tokens">;
export async function record(db: Tx, job: Job, model: string, u: Usage) {
  const t = { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0 }, cost = costOf(model, t);
  // A presentation reads through a connection that can’t write, but what it costs still counts.
  await (isPresenting() ? getWholeDb() : db).insert(assistantUses).values({ job, model, inputTokens: t.input, outputTokens: t.output, cacheReadTokens: t.cacheRead, cacheWriteTokens: t.cacheWrite, cost });
  return cost;
}
/** Turns what went wrong into something to act on. The original may quote the request, so it goes no further. */
export function explain(error: unknown): unknown {
  if (error instanceof AssistantStop) return error;
  if (error instanceof Anthropic.APIUserAbortError) return new AssistantStop(499, "STOPPED", "Stopped.");
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) return new AssistantStop(502, "BAD_KEY", "Anthropic didn’t accept the API key. Check it in your site’s settings.");
  if (error instanceof Anthropic.RateLimitError) return new AssistantStop(503, "BUSY", "Claude is getting too many requests from this key. Wait a minute and try again.");
  if (error instanceof Anthropic.APIConnectionError) return new AssistantStop(502, "UNREACHABLE", "Claude can’t be reached right now. Nothing was changed. Try again in a moment.");
  if (error instanceof Anthropic.APIError) {
    console.error(`A request to Claude failed: ${error.status ?? "no status"} ${error.type ?? ""} ${error.requestID ?? ""}`);
    return /credit balance|billing/i.test(error.apiMessage ?? "") || error.type === "billing_error" ? new AssistantStop(502, "NO_CREDIT", "The Anthropic account behind this key is out of credit.") : new AssistantStop(502, "FAILED", (error.status ?? 0) >= 500 ? "Claude is busy or having trouble. Try again in a moment." : "Claude couldn’t take that request.");
  }
  return error;
}
export function checkStop(reason: string | null) {
  if (reason === "refusal") throw new AssistantStop(422, "DECLINED", "Claude declined to work on this text.");
  if (reason === "max_tokens" || reason === "model_context_window_exceeded") throw new AssistantStop(422, "TOO_LONG", "That was too much at once. Try a shorter passage.");
}

/** Text that stays the same between requests is marked, so reading it again costs a fraction. */
export type Prompt = { system: string; /** Shared by many requests in a row */ steady?: string; text: string };
export const systemBlocks = (p: Pick<Prompt, "system" | "steady">): Anthropic.Beta.Messages.BetaTextBlockParam[] => [
  { type: "text", text: p.system, ...(p.steady ? {} : { cache_control: { type: "ephemeral" as const } }) }, ...(p.steady ? [{ type: "text" as const, text: p.steady, cache_control: { type: "ephemeral" as const } }] : []),
];
/** If the main model's safety checks stop a request, Anthropic's suggested model takes it over. The small one has no stand-in. */
export const standIn = (model: string) => (model === SMALL ? {} : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const });

type Ask = Omit<Anthropic.Beta.Messages.MessageCreateParamsNonStreaming, "model" | "max_tokens" | "betas" | "fallbacks"> & { max_tokens?: number };
/** One request. Whatever it used is written down, even when it's stopped halfway. */
export async function send(db: Tx, job: Job, model: string, body: Ask, o: { signal?: AbortSignal; onText?: (text: string) => void } = {}) {
  let written = 0;
  const stream = client().beta.messages.stream({ max_tokens: 32_000, ...body, model, ...standIn(model) }, { signal: o.signal });
  stream.on("text", (t) => { written += t.length; o.onText?.(t); });
  try { const message = await stream.finalMessage(); return { message, cost: await record(db, job, message.model, message.usage) }; } catch (e) {
    const half = stream.currentMessage; if (half) await record(db, job, half.model, { ...half.usage, output_tokens: Math.max(half.usage.output_tokens, Math.ceil(written / 3.6)) });
    throw explain(e);
  }
}

/** Asks for an answer in an exact shape. */
export async function shaped<T extends z.ZodType>(db: Tx, job: Job, shape: T, p: Prompt, o: { small?: boolean; effort?: "low" | "medium" | "high"; signal?: AbortSignal } = {}): Promise<{ data: z.infer<T>; cost: number }> {
  const s = await allow(db), model = o.small ? SMALL : s.model, { type, schema } = betaZodOutputFormat(shape); let cost = 0;
  for (let last = false; ; last = true) {
    const { message: m, cost: spent } = await send(db, job, model, { max_tokens: o.small ? 16_000 : 32_000, system: systemBlocks(p), messages: [{ role: "user", content: p.text }], output_config: { effort: o.effort ?? "medium", format: { type, schema } } }, { signal: o.signal });
    cost += spent; checkStop(m.stop_reason);
    let raw: unknown; try { raw = JSON.parse(m.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("")); } catch { raw = undefined; }
    const read = m.stop_reason === "end_turn" ? shape.safeParse(raw) : null;
    if (read?.success) return { data: read.data, cost };
    if (last) throw new AssistantStop(502, "UNREADABLE", "Claude’s answer came back broken. Try again.");
  }
}
