import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.beforeEach(({ page }) => page.goto("/design"));

for (const [name, role] of [["Open dialog", "dialog"], ["Open menu", "menu"], ["Open popover", "dialog"], ["From the right", "dialog"], ["Move to trash", "alertdialog"]] as const) {
  test(`${name}: opens by keyboard, closes with Escape and returns focus`, async ({ page }) => {
    const trigger = page.locator("#overlays").getByRole("button", { name, exact: true });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole(role)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole(role)).toBeHidden();
    await expect(trigger).toBeFocused();
  });
}

test("a dialog focuses its first field", async ({ page }) => {
  await page.getByRole("button", { name: "Open dialog" }).click();
  await expect(page.getByLabel("New name")).toBeFocused();
});

test("the palette filters and runs a command", async ({ page }) => {
  await page.getByRole("button", { name: "Open palette" }).click();
  await page.keyboard.type("varn");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Opened Ilse Varnholt", { exact: true })).toBeVisible();
});

test("select and combobox keep the choice", async ({ page }) => {
  await page.getByRole("combobox", { name: "Type" }).click();
  await page.getByRole("option", { name: "Creature" }).click();
  await expect(page.getByRole("combobox", { name: "Type" })).toHaveText("Creature");
  await page.getByRole("button", { name: "Homeworld" }).click();
  await page.keyboard.type("ash");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Homeworld" })).toHaveText("Ash Heron");
});

for (const width of [375, 768, 1440]) {
  test(`the sheet fits and is accessible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
