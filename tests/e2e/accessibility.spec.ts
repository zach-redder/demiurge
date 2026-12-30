import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const at = async (page: Page, title: string) => { const { items } = (await (await page.request.get(`/api/search?q=${encodeURIComponent(title)}`)).json()) as { items: { id: string; title: string }[] }; return items.find((i) => i.title === title)!.id; };
const screens: Record<string, string | ((page: Page) => Promise<string>)> = {
  Home: "/", Inbox: "/inbox", Universe: "/universe", Worlds: "/worlds", Characters: "/characters", Peoples: "/peoples", Lore: "/lore", Stories: "/stories", Timeline: "/timeline", Workshop: "/workshop", Production: "/production", Coverage: "/coverage", Names: "/names", Library: "/library",
  Flags: "/flags", Graph: "/graph", Search: "/search", Import: "/import", Trash: "/trash", Map: "/map", "Assistant settings": "/settings?tab=assistant", Backups: "/settings?tab=backups",
  "A page": async (p) => `/e/${await at(p, "Harrowmere")}`, "A piece": async (p) => `/e/${await at(p, "The Winter the Kilns Went Out")}`, "Its workspace": async (p) => `/e/${await at(p, "The Winter the Kilns Went Out")}/work`,
};
/** Everything Tab reaches: is it on screen, is its focus drawn, does it have a name? */
const walk = async (page: Page, steps: number) => {
  const wrong = new Set<string>(); let reached = 0;
  for (let i = 0; i < steps; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null; if (!e || e === document.body) return null;
      // The mark is whatever changes on it, or on what holds it, when it has the focus
      const near = [e, e.parentElement, e.closest("label, li, form, [data-field]")].filter((x) => x !== null), look = () => near.map((x) => { const s = getComputedStyle(x); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderColor, s.backgroundColor].join(); }).join("|");
      const b = e.getBoundingClientRect(), focused = look(); e.blur(); const marked = e.isContentEditable || look() !== focused; e.focus({ preventScroll: true });
      return { what: `<${e.tagName.toLowerCase()}> ${(e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 50)}`, marked, seen: b.width > 0 && b.height > 0 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth };
    });
    if (!r) break; reached++; if (!r.marked) wrong.add(`no focus mark: ${r.what}`); if (!r.seen) wrong.add(`off screen: ${r.what}`);
  }
  return { reached, wrong: [...wrong] };
};

for (const [name, where] of Object.entries(screens)) {
  test(`${name}: keyboard, contrast and stillness`, async ({ browser }) => {
    test.setTimeout(60_000);
    for (const width of [375, 1440]) {
      const context = await browser.newContext({ storageState: ".local/e2e-state.json", viewport: { width, height: 900 }, reducedMotion: "reduce" }), page = await context.newPage(); await page.goto(typeof where === "string" ? where : await where(page)); await page.getByRole("heading", { level: 1 }).locator("visible=true").first().waitFor(); await page.waitForLoadState("networkidle");
      expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`), `${width}`).toEqual([]);
      const { reached, wrong } = await walk(page, 45); expect(wrong, `${width}`).toEqual([]); expect(reached).toBeGreaterThan(5);
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && Number(a.effect?.getComputedTiming().duration) > 1).length), `${width}: moving`).toBe(0);
      await context.close();
    }
  });
}
test("the assistant and the palette open, trap nothing and give focus back", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" }); // So nothing is caught halfway through fading
  await page.goto("/"); const open = page.getByRole("button", { name: "Assistant", exact: true }); await open.focus(); await page.keyboard.press("Enter"); const panel = page.getByRole("complementary").filter({ hasText: /Ask/ }).last(); await expect(panel).toBeVisible();
  expect((await new AxeBuilder({ page }).exclude('[data-radix-popper-content-wrapper]:has([role="tooltip"])').analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 200)}`)).toEqual([]); expect((await walk(page, 40)).wrong).toEqual([]);
  await open.focus(); await page.keyboard.press("Control+k"); await expect(page.getByRole("combobox").first()).toBeFocused(); expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 200)}`)).toEqual([]); await page.keyboard.press("Escape"); await expect(open).toBeFocused();
});
test("a dialog opened from a menu gives the keyboard back to the menu's button", async ({ page }) => {
  await page.goto(`/e/${await at(page, "Harrowmere")}`); const menu = page.getByRole("button", { name: "Page menu" }); await menu.focus(); await page.keyboard.press("Enter"); await page.getByRole("menuitem", { name: /trash/i }).focus(); await page.keyboard.press("Enter");
  await expect(page.getByRole("alertdialog").or(page.getByRole("dialog")).first()).toBeVisible(); await page.keyboard.press("Escape"); await expect(menu).toBeFocused();
});
