import "server-only";
import { safeError } from "@/server/safe-error";
import { mkdirSync, writeFileSync } from "node:fs";
import { nextCookies } from "better-auth/next-js";
import { after } from "next/server";
import { Resend } from "resend";
import { getWholeDb } from "@/server/db";
import { env } from "@/server/env";
import { createAuth } from "./auth-config";

async function deliver({ email, url }: { email: string; url: string }) {
  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  // On this computer the link is printed, even when the hosted site's keys are in .env.
  if (!process.env.VERCEL) {
    mkdirSync(".local", { recursive: true });
    writeFileSync(process.env.LINK_FILE ?? ".local/sign-in-link.txt", url);
    console.log(`\nSign in to Demiurge:\n${url}\n`);
    return;
  }
  if (!RESEND_API_KEY) throw new Error("RESEND_API_KEY isn't set, so no sign-in email was sent.");
  const { error } = await new Resend(RESEND_API_KEY).emails.send({
    from: EMAIL_FROM || "Demiurge <onboarding@resend.dev>",
    to: email,
    subject: "Sign in to Demiurge",
    text: `Open this link to sign in. It works once, for 10 minutes.\n\n${url}\n\nIf you didn't ask for it, ignore this email.`,
  });
  if (error) throw new Error(`Sign-in email failed: ${error.message}`);
}

const build = () => createAuth({
  db: getWholeDb(), owner: env.ownerEmail, baseURL: env.baseUrl, secret: env.authSecret, google: env.google,
  // Sent after the response, so its timing can't reveal whose address was right.
  sendLink: async (link) => { after(() => deliver(link).catch((e) => console.error(safeError(e)))); },
  plugins: [nextCookies()],
});
let auth: ReturnType<typeof build> | undefined;
export const getAuth = () => (auth ??= build());
