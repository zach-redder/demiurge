import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

for (const path of ["/", "/inbox", "/worlds", "/design", "/no-such-page", "/worlds/secret", "/search", "/library", "/flags", "/graph", "/trash", "/import", "/settings", "/e/00000000-0000-4000-8000-000000000000", "/e/00000000-0000-4000-8000-000000000000/history", "/e/00000000-0000-4000-8000-000000000000/work", "/e/00000000-0000-4000-8000-000000000000/draw"]) {
  test(`signed out, ${path} goes to sign-in`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    expect([r.status(), r.headers().location]).toEqual([307, "/sign-in"]);
  });
}
test("signed out, page data is refused too", async ({ request }) => {
  const r = await request.get("/worlds", { headers: { rsc: "1" }, maxRedirects: 0 });
  expect(r.status()).toBe(307);
});
for (const path of ["/api/files/a.png", "/api/no-such-route", "/api/files", "/api/search", "/api/graph", "/api/map", "/api/library", "/api/import", "/api/export", "/api/export/00000000-0000-4000-8000-000000000000", "/api/entries/00000000-0000-4000-8000-000000000000", "/api/work/00000000-0000-4000-8000-000000000000", "/api/chart/00000000-0000-4000-8000-000000000000", "/api/print/00000000-0000-4000-8000-000000000000", "/api/prompt/00000000-0000-4000-8000-000000000000", "/api/names", "/api/pair", "/api/assistant/status", "/api/assistant/ask", "/api/backups", "/api/backups/2026-01-01-080000.zip", "/api/scheduled/backup"]) {
  test(`signed out, ${path} is refused`, async ({ request }) => {
    for (const r of [await request.get(path), await request.post(path)]) {
      expect(r.status()).toBe(401);
      expect((await r.json()).error.code).toBe("UNAUTHORIZED");
    }
  });
}
test("a forged session cookie doesn't work", async ({ request }) => {
  const r = await request.get("/worlds", { headers: { cookie: "better-auth.session_token=made-up.signature" }, maxRedirects: 0 });
  expect(r.status()).toBe(307);
});
