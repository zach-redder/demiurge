import { NextResponse, type NextRequest } from "next/server";
import { denied, ownerFrom } from "@/server/guard";

/** First check on every request. Real and made-up addresses get the same answer. */
export async function proxy(request: NextRequest) {
  if (await ownerFrom(request.headers)) return NextResponse.next();
  return request.nextUrl.pathname.startsWith("/api/") ? denied() : NextResponse.redirect(new URL("/sign-in", request.url), 307);
}

// Open: the sign-in page, its endpoint, and built assets.
export const config = { matcher: ["/((?!sign-in$|api/auth/|_next/static/|_next/image|icon\\.svg$).*)"] };
