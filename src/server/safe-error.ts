/**
 * An error that is safe to log. A failed query carries its parameters, which are the owner's own writing,
 * and Postgres adds the offending row as `detail`. Only what helps find the fault is kept.
 */
export function safeError(error: unknown): unknown {
  let cause = error;
  for (let depth = 0; cause instanceof Error && depth < 5; depth++) {
    const e = cause as Error & { query?: unknown; severity?: unknown; code?: unknown; constraint?: unknown; table?: unknown; column?: unknown };
    if (e.name === "DrizzleQueryError" || e.query !== undefined || e.severity !== undefined) {
      const pg = (e.severity === undefined && e.cause instanceof Error ? e.cause : e) as typeof e;
      const facts = (["code", "table", "column", "constraint"] as const).flatMap((k) => (typeof pg[k] === "string" ? [`${k} ${pg[k]}`] : []));
      const safe = new Error(`A database query failed${facts.length ? ` (${facts.join(", ")})` : ""}.`);
      // Only the lines that say where: the first lines of a stack repeat the message.
      const original = error instanceof Error ? error.stack ?? "" : "";
      safe.stack = [`Error: ${safe.message}`, ...original.split("\n").filter((l) => /^\s+at .+:\d+:\d+\)?$/.test(l))].join("\n");
      return safe;
    }
    cause = e.cause;
  }
  return error;
}
