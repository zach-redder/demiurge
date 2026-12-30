import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("the palette opens by keyboard and goes places", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("worl");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/worlds");
  await expect(page.getByRole("link", { name: "Worlds" })).toHaveAttribute("aria-current", "page");
});

test("panels toggle by keyboard and are remembered", async ({ page }) => {
  await page.goto("/lore");
  const sidebar = page.getByRole("complementary", { name: "Sidebar" }), side = page.getByRole("complementary", { name: "Side panel" });
  await expect(sidebar.getByText("Pinned", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+Backslash");
  await expect(sidebar.getByText("Pinned", { exact: true })).toBeHidden();
  await page.keyboard.press("Control+Shift+Backslash");
  await expect(side.getByRole("tab", { name: "Backlinks" })).toBeVisible();
  await page.reload();
  await expect(side).toBeVisible();
  await expect(sidebar.getByText("Pinned", { exact: true })).toBeHidden();
});

test("on a phone the sidebar is a drawer that closes when you choose", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open the menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Characters" }).click();
  await expect(page).toHaveURL("/characters");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("losing the connection says so", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("You’re offline.")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("You’re offline.")).toBeHidden();
});

test("a made-up address shows the not-found page", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Uncharted" })).toBeVisible();
});

test("signing out ends the session for good", async ({ browser, baseURL }) => {
  // Uses its own session so the shared one keeps working.
  const { readFileSync, rmSync, existsSync } = await import("node:fs");
  const { LINK, OWNER } = await import("../../playwright.config");
  rmSync(LINK, { force: true });
  const context = await browser.newContext({ storageState: undefined, baseURL });
  const page = await context.newPage();
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(OWNER);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect.poll(() => existsSync(LINK)).toBe(true);
  await page.goto(readFileSync(LINK, "utf8"));
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  const old = await context.cookies();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await context.addCookies(old);
  await page.goto("/worlds");
  await expect(page).toHaveURL(/\/sign-in$/);
  await context.close();
});

for (const width of [375, 768, 1440]) {
  for (const path of ["/", "/worlds", "/sign-in"]) {
    test(`${path} fits and is accessible at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }
}
