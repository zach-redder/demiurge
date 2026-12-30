import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ZodError } from "zod";
import { getAuth } from "@/server/auth";
import { env } from "@/server/env";
import { isOwnerEmail } from "@/server/owner";
import { safeError } from "@/server/safe-error";
import { BadFile } from "@/server/world/assets";
import { AssistantStop } from "@/server/ai/claude";
import { NotFound } from "@/server/world/universe";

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
  // Next.js logs whatever an action throws.
  try { return await action(...args); } catch (error) { throw safeError(error); }
};

export const failure = (status: number, code: string, message: string) => Response.json({ error: { code, message, status } }, { status });
export const denied = () => failure(401, "UNAUTHORIZED", "Sign in first.");

/** Another site can't use the owner's session to change anything. */
export function fromElsewhere(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return false;
  const origin = request.headers.get("origin");
  return origin ? new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host")) : request.headers.get("sec-fetch-site") === "cross-site";
}

/** The only way to export a route handler. */
export const ownerRoute = <C>(handler: (request: Request, context: C) => Promise<Response>) => async (request: Request, context: C) => {
  if (!(await ownerFrom(request.headers))) return denied();
  if (fromElsewhere(request)) return failure(403, "FORBIDDEN", "This request came from another site.");
  try { return await handler(request, context); } catch (error) {
    if (error instanceof NotFound) return failure(404, "NOT_FOUND", error.message);
    if (error instanceof AssistantStop) return failure(error.status === 499 ? 400 : error.status, error.code, error.message);
    if (error instanceof BadFile) return failure(400, "BAD_FILE", error.message);
    if (error instanceof ZodError || error instanceof SyntaxError) return failure(400, "INVALID", "That request isn’t in the right form.");
    console.error(safeError(error));
    return failure(500, "FAILED", "Something went wrong on the server. Nothing was changed.");
  }
};
