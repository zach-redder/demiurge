import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ZodError } from "zod";
import { PRESENTING_COOKIE } from "@/lib/panels";
import { getAuth } from "@/server/auth";
import { asPresenting } from "@/server/db";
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

export const WHILE_PRESENTING = "You’re presenting, so nothing can be changed. Leave presentation mode first.";
const presents = (request: Request) => new RegExp(`(?:^|;\\s*)${PRESENTING_COOKIE}=1(?:;|$)`).test(request.headers.get("cookie") ?? "");

/** The only way to export a server action. */
export const ownerAction = <A extends unknown[], R>(action: (...args: A) => Promise<R>) => async (...args: A): Promise<R> => {
  await requireOwner();
  // Every action changes something, and a presentation changes nothing.
  if ((await cookies()).get(PRESENTING_COOKIE)?.value === "1") throw safeError(new Error(WHILE_PRESENTING));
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
export const ownerRoute = <C>(handler: (request: Request, context: C) => Promise<Response>, /** What a presentation may use besides plain reads */ whilePresenting: (path: string) => boolean = () => false) => async (request: Request, context: C) => {
  if (!(await ownerFrom(request.headers))) return denied();
  if (fromElsewhere(request)) return failure(403, "FORBIDDEN", "This request came from another site.");
  const presenting = presents(request), path = new URL(request.url).pathname;
  if (presenting && request.method !== "GET" && !whilePresenting(path)) return failure(503, "PRESENTING", WHILE_PRESENTING); // 503, because another tab keeps its unsaved work and tries again
  try { return await asPresenting(presenting, () => handler(request, context)); } catch (error) {
    if (error instanceof NotFound) return failure(404, "NOT_FOUND", error.message);
    if (error instanceof AssistantStop) return failure(error.status === 499 ? 400 : error.status, error.code, error.message);
    if (error instanceof BadFile) return failure(400, "BAD_FILE", error.message);
    if (error instanceof ZodError || error instanceof SyntaxError) return failure(400, "INVALID", "That request isn’t in the right form.");
    console.error(safeError(error));
    return failure(500, "FAILED", "Something went wrong on the server. Nothing was changed.");
  }
};
