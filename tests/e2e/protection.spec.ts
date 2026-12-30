import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

for (const path of ["/", "/inbox", "/worlds", "/design", "/no-such-page", "/worlds/secret"]) {
  test(`signed out, ${path} goes to sign-in`, async ({ request }) => {
    const r = await request.get(path, { maxRedirects: 0 });
    expect([r.status(), r.headers().location]).toEqual([307, "/sign-in"]);
  });
}
test("signed out, page data is refused too", async ({ request }) => {
  const r = await request.get("/worlds", { headers: { rsc: "1" }, maxRedirects: 0 });
  expect(r.status()).toBe(307);
});
for (const path of ["/api/files/a.png", "/api/no-such-route"]) {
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
