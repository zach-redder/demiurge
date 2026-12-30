import { existsSync, readFileSync, rmSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { LINK, OWNER, STATE } from "../../playwright.config";

// In order: the stranger check relies on no link having been sent yet.
test("a stranger gets the same answer and no link, then the owner gets in once", async ({ page, context }) => {
  rmSync(LINK, { force: true });
  const ask = async (email: string) => {
    await page.goto("/sign-in");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Email me a link" }).click();
    const answer = page.getByRole("status").filter({ hasText: "Check your email" });
    await expect(answer).toBeVisible();
    return answer.innerText();
  };
  const stranger = await ask("stranger@example.com");
  await page.waitForTimeout(500);
  expect(existsSync(LINK)).toBe(false);

  expect(await ask(OWNER)).toBe(stranger);
  await expect.poll(() => existsSync(LINK)).toBe(true);
  const link = readFileSync(LINK, "utf8");
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Home", level: 1 })).toBeVisible();
  await context.storageState({ path: STATE });

  await context.clearCookies();
  await page.goto(link);
  await expect(page).toHaveURL(/\/sign-in\?error=/);
  await expect(page.getByText("already used")).toBeVisible();
});
