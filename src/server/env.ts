import "server-only";

function need(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set. Local development: run npm run db:start. Vercel: add it in the project's settings.`);
  return value;
}

export const env = {
  get databaseUrl() { return need("DATABASE_URL"); },
  /** Neon's pooled address drops connection settings, and presentation mode depends on them. */
  get directDatabaseUrl() { return process.env.DATABASE_URL_UNPOOLED || need("DATABASE_URL"); },
  get authSecret() { return need("BETTER_AUTH_SECRET"); },
  get ownerEmail() { return need("OWNER_EMAIL"); },
  /** Production uses its stable address; each preview uses its own. */
  get baseUrl() {
    const { BETTER_AUTH_URL, VERCEL_ENV, VERCEL_PROJECT_PRODUCTION_URL, VERCEL_URL } = process.env;
    if (BETTER_AUTH_URL) return BETTER_AUTH_URL;
    const host = VERCEL_ENV === "production" ? VERCEL_PROJECT_PRODUCTION_URL : VERCEL_URL;
    return host ? `https://${host}` : "http://localhost:4400";
  },
  get google() {
    const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = process.env;
    return clientId && clientSecret ? { clientId, clientSecret } : undefined;
  },
};
