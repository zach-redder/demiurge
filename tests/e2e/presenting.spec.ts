import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const editor = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true }), title = (page: Page) => page.getByRole("textbox", { name: "Title" });
async function make(page: Page, type: string, name: string) {
  await page.goto("/lore"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(`New ${type}`); await page.getByRole("option", { name: `New ${type}`, exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(name); await page.getByRole("button", { name: "Create page" }).click(); await expect(title(page)).toHaveValue(name); await expect(editor(page)).toBeVisible(); return page.url().split("/").at(-1)!.split("?")[0];
}
const stop = (page: Page) => page.getByRole("button", { name: "Stop presenting" });
const present = async (page: Page) => { await page.keyboard.press("Control+k"); await page.getByRole("combobox").fill("Present"); await page.getByRole("option", { name: "Present your world" }).click(); await expect(stop(page)).toBeVisible({ timeout: 15_000 }); };
const save = (page: Page, id: string, patch: object, links: object = {}) => page.evaluate(async ([id, patch, links]) => { const now = await (await fetch(`/api/entries/${id as string}?full=1`)).json() as { version: number }; return (await fetch(`/api/entries/${id as string}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version: now.version, patch, links }) })).status; }, [id, patch, links] as const);

test("an audience never sees secrets, and nothing can be changed or lost", async ({ page }) => {
  test.setTimeout(90_000);
  const villain = await make(page, "character", "Test Masked One"), hero = await make(page, "character", "Test Plain One"); expect(await save(page, hero, { authorNotes: "Quietly the heir." })).toBe(200);
  const reveal = await make(page, "reveal", "Test Unmasking"), field = (await page.locator('[id^="field-"]').filter({ hasText: "Hides until" }).getAttribute("id"))!.slice(6); expect(await save(page, reveal, {}, { [field]: [villain] })).toBe(200);
  await page.goto(`/e/${hero}`); await expect(page.getByLabel("Author notes")).toHaveValue("Quietly the heir."); await editor(page).click(); await page.keyboard.type("Typed just before.");
  await present(page);
  await expect(page.getByText("Typed just before.")).toBeVisible(); expect(await page.content()).not.toContain("Quietly the heir"); await expect(editor(page)).toHaveCount(0); await expect(page.getByRole("button", { name: "Page menu" })).toHaveCount(0); await expect(page.getByRole("button", { name: "Capture an idea" })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
  // The same through every way of asking
  const ask = (url: string) => page.request.get(url); expect((await ask(`/api/entries/${villain}`)).status()).toBe(404); expect(await (await ask("/api/search?q=Masked")).text()).not.toContain("Masked"); expect(await (await ask(`/api/entries/${hero}?card=1&full=1`)).text()).not.toContain("heir");
  for (const url of ["/api/graph", "/api/map", "/api/export/" + hero]) expect(await (await ask(url)).text(), url).not.toMatch(/Masked One|Unmasking|Quietly/); expect((await ask("/api/export")).status()).toBe(403);
  const one = async (q: string) => ((await (await page.request.get(`/api/search?q=${encodeURIComponent(q)}`)).json()) as { items: { id: string; title: string }[] }).items.find((i) => i.title === q)!.id;
  for (const path of ["/", "/characters", "/stories", "/timeline", "/map", "/library", `/e/${hero}`, `/e/${await one("Ilse Varnholt")}`, `/e/${await one("Harrowmere")}`, `/e/${await one("The Winter the Kilns Went Out")}`]) {
    await page.goto(path); await expect(stop(page)).toBeVisible(); await page.waitForLoadState("networkidle");
    const controls = await page.locator("button:visible, a:visible, input:visible:not([type=search])").evaluateAll((all) => all.map((e) => (e.getAttribute("aria-label") ?? (e as HTMLElement).innerText).trim())); expect(controls.filter((c) => /^(new|add|remove|describe|flag|upload|capture|draw|start|choose (files|a folder)|build)\b/i.test(c)), path).toEqual([]);
  }
  for (const path of ["/settings", "/trash", "/inbox", "/names"]) { await page.goto(path); await expect(page).toHaveURL(/:\d+\/$/); }
  for (const path of ["/", "/characters"]) { await page.goto(path); await expect(stop(page)).toBeVisible(); expect(await page.content(), path).not.toMatch(/Masked One|Unmasking/); }
  // Every screen, as the server sends it
  const paths = ["/inbox", "/universe", "/worlds", "/peoples", "/lore", "/stories", "/timeline", "/workshop", "/map", "/production", "/coverage", "/names", "/library", "/flags", "/graph", "/search", "/import", "/trash", "/settings", `/e/${hero}/history`, `/e/${hero}/work`, "/api/library", "/api/names", "/api/pair"];
  for (const path of paths) { const r = await ask(path), text = await r.text(); expect(r.status(), path).toBeLessThan(500); expect(text, path).not.toMatch(/Masked One|Unmasking|Quietly the heir|Internal Server Error|\\?"digest\\?":\\?"\d/); }
  await page.goto(`/e/${villain}`); await expect(page.getByText("Test Masked One")).toHaveCount(0);
  // Nothing is written, whatever is sent
  await page.goto(`/e/${hero}`); await expect(stop(page)).toBeVisible(); expect(await save(page, hero, { title: "Changed" })).toBe(503); expect((await page.request.post("/api/map", { data: {} })).status()).toBe(503);
  await stop(page).click(); await expect(page.getByLabel("Author notes")).toHaveValue("Quietly the heir.", { timeout: 15_000 }); await expect(title(page)).toHaveValue("Test Plain One"); await expect(editor(page)).toContainText("Typed just before.");
  await editor(page).click(); await page.keyboard.press("End"); const saved = page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST"); await page.keyboard.type(" And after."); expect((await saved).status()).toBe(200);
});

test("another open tab hides its secrets too, and keeps what it couldn't save", async ({ page, context }) => {
  const id = await make(page, "character", "Test Two Tabs"); expect(await save(page, id, { authorNotes: "Tab secret." })).toBe(200); await page.reload(); await expect(page.getByLabel("Author notes")).toHaveValue("Tab secret.");
  const other = await context.newPage(); await other.goto("/lore"); await other.getByRole("button", { name: "Capture an idea" }).waitFor(); await present(other); await expect(stop(page)).toBeVisible({ timeout: 15_000 }); expect(await page.content()).not.toContain("Tab secret"); await stop(other).click(); await expect(page.getByLabel("Author notes")).toHaveValue("Tab secret.", { timeout: 15_000 });
});

test("the workspace can be read, not written, while presenting", async ({ page }) => {
  await page.goto("/stories"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); const items = ((await (await page.request.get("/api/search?q=Winter%20the%20Kilns")).json()) as { items: { id: string }[] }).items;
  await page.goto(`/e/${items[0].id}/work`); await page.getByRole("button", { name: "Add a scene" }).click(); await expect(page.locator('[contenteditable="true"]').first()).toBeVisible(); await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible(); await present(page);
  await page.goto(`/e/${items[0].id}/work`); await expect(stop(page)).toBeVisible(); await page.waitForLoadState("networkidle"); await expect(page.locator('[contenteditable="true"]')).toHaveCount(0); await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0); await stop(page).click(); await expect(page.locator('[contenteditable="true"]').first()).toBeVisible({ timeout: 15_000 });
});

test("backups are made, listed and downloaded, but not in front of an audience", async ({ page }) => {
  await page.goto("/settings?tab=backups"); await page.getByRole("button", { name: "Back up now" }).click(); await expect(page.getByText("Backed up", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  const link = page.getByRole("list", { name: "Backups" }).getByRole("link").first(); await expect(link).toBeVisible(); const url = (await link.getAttribute("href"))!, file = await page.request.get(url); expect(file.status()).toBe(200); expect((await file.body()).subarray(0, 2).toString()).toBe("PK");
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]); expect((await page.request.get("/api/backups/..%2F..%2Fsecret.zip")).status()).toBe(404);
  await present(page); expect((await page.request.get(url)).status()).toBe(403); await stop(page).click(); await expect(page.getByRole("button", { name: "Writing", exact: true })).toBeVisible({ timeout: 15_000 });
});
