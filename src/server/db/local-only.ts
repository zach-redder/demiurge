const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Guards anything that adds sample data or wipes tables, so it can never reach a real database. */
export function assertLocalDatabase(url: string | undefined) {
  const parsed = url && URL.canParse(url) ? new URL(url) : null;
  if (!parsed || !LOCAL.has(parsed.hostname) || parsed.searchParams.has("host")) {
    throw new Error("This only runs against a local database.");
  }
}
