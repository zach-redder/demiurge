import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createAuth } from "@/server/auth-config";
import { users, verifications } from "@/server/db/schema";
import { freshDatabase } from "../helpers/database";

const OWNER = "owner@example.com", STRANGER = "stranger@example.com", base = "http://localhost:3000";
let t: Awaited<ReturnType<typeof freshDatabase>>;
let sent: { email: string; url: string }[] = [];

beforeAll(async () => { t = await freshDatabase(); });
afterAll(() => t.pool.end());
beforeEach(async () => {
  sent = [];
  await t.pool.query("truncate users, sessions, accounts, verifications, rate_limits");
});

const authFor = (owner: string) => createAuth({
  db: t.db, owner, baseURL: base, secret: "a-test-secret-that-is-long-enough-for-this",
  sendLink: async (link) => { sent.push(link); },
});
const ask = (auth: ReturnType<typeof authFor>, email: string) =>
  auth.handler(new Request(`${base}/api/auth/sign-in/magic-link`, {
    method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email, callbackURL: "/" }),
  }));
const cookieFrom = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

describe("sign-in", () => {
  it("lets the owner in by link, once", async () => {
    const auth = authFor(OWNER);
    expect((await ask(auth, "Owner@Example.com")).status).toBe(200);
    expect(sent.map((s) => s.email)).toEqual([OWNER]);

    const first = await auth.handler(new Request(sent[0].url));
    const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(first) }) });
    expect(session?.user.email).toBe(OWNER);

    const again = await auth.handler(new Request(sent[0].url));
    expect(cookieFrom(again)).not.toContain("session_token");
  });

  it("answers a stranger exactly like the owner, but sends nothing and creates no one", async () => {
    const auth = authFor(OWNER);
    const [a, b] = [await ask(auth, OWNER), await ask(auth, STRANGER)];
    expect([b.status, await b.text()]).toEqual([a.status, await a.text()]);
    expect(sent.map((s) => s.email)).toEqual([OWNER]);
    expect(await t.db.select().from(users)).toEqual([]);
  });

  it("refuses a stranger even with a valid link", async () => {
    await ask(authFor(STRANGER), STRANGER);
    const response = await authFor(OWNER).handler(new Request(sent[0].url));
    expect(cookieFrom(response)).not.toContain("session_token");
    expect(await t.db.select().from(users)).toEqual([]);
  });

  it("refuses a stranger who already has an account row", async () => {
    await t.db.insert(users).values({ name: "", email: STRANGER, emailVerified: true });
    await ask(authFor(STRANGER), STRANGER);
    const response = await authFor(OWNER).handler(new Request(sent[0].url));
    expect(cookieFrom(response)).not.toContain("session_token");
  });

  it("refuses the owner's own address when nobody has verified it", async () => {
    const context = await authFor(OWNER).$context;
    const made = await context.internalAdapter.createUser({ email: OWNER, name: "", emailVerified: false }, { method: "oauth" }).catch(() => null);
    expect(made).toBeFalsy();
    expect(await t.db.select().from(users)).toEqual([]);
  });

  it("stores links hashed", async () => {
    await ask(authFor(OWNER), OWNER);
    const token = new URL(sent[0].url).searchParams.get("token")!;
    const [row] = await t.db.select().from(verifications);
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it("has no password sign-up", async () => {
    const response = await authFor(OWNER).handler(new Request(`${base}/api/auth/sign-up/email`, {
      method: "POST", headers: { "content-type": "application/json", origin: base }, body: JSON.stringify({ email: OWNER, password: "long-enough-password", name: "x" }),
    }));
    expect(response.ok).toBe(false);
    expect(await t.db.select().from(users)).toEqual([]);
  });
});
