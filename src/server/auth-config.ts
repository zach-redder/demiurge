import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { magicLink } from "better-auth/plugins";
import type { Database } from "@/server/db";
import * as schema from "@/server/db/schema";
import { isOwnerEmail } from "@/server/owner";

type Setup = {
  db: Database;
  owner: string;
  baseURL: string;
  secret: string;
  sendLink: (link: { email: string; url: string }) => Promise<void>;
  google?: { clientId: string; clientSecret: string };
  plugins?: BetterAuthPlugin[];
};

export function createAuth({ db, owner, baseURL, secret, sendLink, google, plugins = [] }: Setup) {
  const isOwner = (email: string | null | undefined) => isOwnerEmail(email, owner);
  return betterAuth({
    appName: "Demiurge",
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: "pg", schema, usePlural: true, transaction: true }),
    socialProviders: google ? { google } : undefined,
    onAPIError: { errorURL: "/sign-in" },
    rateLimit: { enabled: true, storage: "database", customRules: { "/sign-in/magic-link": { window: 60, max: 5 } } },
    advanced: { database: { generateId: "uuid" } },
    user: {
      // The address only proves anything if whoever vouches for it has verified it.
      validateUserInfo: ({ user }) => (user.emailVerified && isOwner(user.email) ? undefined : { error: "not_allowed", errorDescription: "This site is private." }),
    },
    databaseHooks: {
      user: { create: { before: async (user) => (user.emailVerified && isOwner(user.email) ? undefined : false) } },
      session: {
        create: {
          before: async (session) => {
            const user = await db.query.users.findFirst({ where: (u, { eq }) => eq(u.id, session.userId) });
            // A user created in this same request isn't visible here yet; the hook above has already checked it.
            return user && !(user.emailVerified && isOwner(user.email)) ? false : undefined;
          },
        },
      },
    },
    plugins: [
      magicLink({
        storeToken: "hashed",
        expiresIn: 600,
        // Everyone gets the same answer; only the owner gets a link, at the address in the settings.
        sendMagicLink: async ({ email, url }) => { if (isOwner(email)) await sendLink({ email: owner.trim().toLowerCase(), url }); },
      }),
      ...plugins,
    ],
  });
}
