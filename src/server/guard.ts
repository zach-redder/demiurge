import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "@/server/auth";
import { env } from "@/server/env";
import { isOwnerEmail } from "@/server/owner";

export type Owner = { id: string; email: string };

export async function ownerFrom(requestHeaders: Headers): Promise<Owner | null> {
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  return session?.user.emailVerified && isOwnerEmail(session.user.email, env.ownerEmail) ? { id: session.user.id, email: session.user.email } : null;
}

/** Every page and every read of the owner's data goes through this. Once per request. */
export const requireOwner = cache(async (): Promise<Owner> => (await ownerFrom(await headers())) ?? redirect("/sign-in"));

/** The only way to export a server action. */
export const ownerAction = <A extends unknown[], R>(action: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
  await requireOwner();
  return action(...args);
};

export const denied = () => Response.json({ error: { code: "UNAUTHORIZED", message: "Sign in first.", status: 401 } }, { status: 401 });

/** The only way to export a route handler. */
export const ownerRoute = <C>(handler: (request: Request, context: C) => Promise<Response>) => async (request: Request, context: C) =>
  (await ownerFrom(request.headers)) ? handler(request, context) : denied();
