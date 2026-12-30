import { expect, test, type Page } from "@playwright/test";

const editor = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true }), title = (page: Page) => page.getByRole("textbox", { name: "Title" });
const saved = (page: Page) => expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
/** Waits for a save the server accepted, so "Saved" from before the change can't pass. */
const saves = async (page: Page, change: () => Promise<unknown>) => { const answer = page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST" && r.ok()); await change(); await answer; await saved(page); };

async function make(page: Page, type: string, name: string) {
  await page.goto("/lore");
  await page.getByRole("button", { name: "Capture an idea" }).waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(`New ${type}`);
  await page.getByRole("option", { name: `New ${type}`, exact: true }).click();
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create page" }).click();
  await expect(title(page)).toHaveValue(name);
  await expect(editor(page)).toBeVisible();
  return page.url();
}
async function open(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Capture an idea" }).waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(name);
  await page.getByRole("option", { name: new RegExp(`^${name}`) }).first().click();
  await expect(title(page)).toHaveValue(name);
}

test("nothing typed is lost: leave, come back, type more, reload", async ({ page }) => {
  await make(page, "term", "Test Emberglass");
  await saves(page, async () => { await editor(page).click(); await page.keyboard.type("First thought. "); });
  // Leaves before the next save has gone out.
  await page.keyboard.type("Second thought. ");
  await page.getByRole("complementary", { name: "Sidebar" }).getByRole("link", { name: "Lore" }).click();
  await expect(page).toHaveURL("/lore");
  await page.goBack();
  await expect(editor(page)).toHaveText("First thought. Second thought. ");
  await saves(page, async () => { await editor(page).click(); await page.keyboard.press("Control+End"); await page.keyboard.type("Third thought."); });
  await page.reload();
  await expect(editor(page)).toHaveText("First thought. Second thought. Third thought.");
});

test("work done offline is kept and saved once the connection is back", async ({ page, context }) => {
  await make(page, "term", "Test Offline");
  await context.setOffline(true);
  await editor(page).click();
  await page.keyboard.type("Written in the dark.");
  await expect(page.getByRole("banner").getByText("Not saving")).toBeVisible();
  await saves(page, () => context.setOffline(false));
  await page.reload();
  await expect(editor(page)).toHaveText("Written in the dark.");
});

test("two tabs can't overwrite each other without asking", async ({ page, context }) => {
  const url = await make(page, "term", "Test Two Tabs"), other = await context.newPage();
  await other.goto(url);
  await expect(editor(other)).toBeVisible();
  await saves(page, async () => { await editor(page).click(); await page.keyboard.type("From the first tab."); });
  await editor(other).click();
  await other.keyboard.type("From the second tab.");
  await expect(other.getByText("This page changed somewhere else")).toBeVisible();
  await saves(other, () => other.getByRole("button", { name: "Save mine on top" }).click());
  await other.getByRole("link", { name: "History" }).click();
  await expect(other.getByRole("heading", { name: "History of Test Two Tabs" })).toBeVisible();
  await other.getByRole("navigation", { name: "Versions" }).getByRole("link").nth(1).click();
  await expect(other.getByRole("article", { name: "Version" })).toContainText("From the first tab.");
});

test("[[ links a page, and the other page shows it", async ({ page }) => {
  await make(page, "term", "Test Sootmark");
  await saves(page, async () => {
    await editor(page).click();
    await page.keyboard.type("Seen only on [[Harrow");
    await expect(page.getByRole("listbox", { name: "Pages" }).getByRole("option", { name: /^Harrowmere/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type(" in winter.");
  });
  await expect(editor(page).getByRole("link", { name: "Harrowmere" })).toBeVisible();
  await open(page, "Harrowmere");
  await expect(page.getByRole("region", { name: "Links here" }).getByRole("link", { name: "Test Sootmark" })).toBeVisible();
});

test("an older version can be read and restored", async ({ page }) => {
  await make(page, "term", "Test History");
  await saves(page, () => title(page).fill("Test History Renamed"));
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("navigation", { name: "Versions" }).getByRole("link").last().click();
  await expect(page.getByRole("article", { name: "Version" }).getByRole("heading", { name: "Test History", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Restore this version" }).click();
  await expect(title(page)).toHaveValue("Test History");
  // And the page is live, not showing what it held before.
  await saves(page, () => title(page).fill("Test History Again"));
});

test("capture, then turn the note into a page", async ({ page }) => {
  await page.goto("/worlds");
  await page.getByRole("button", { name: "Capture an idea" }).waitFor();
  await page.keyboard.press("Alt+n");
  await page.getByRole("textbox", { name: "Your idea" }).fill("Test moths that eat lamplight\nThey come at dusk.");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByText("It’s in your Inbox", { exact: true })).toBeVisible();
  await page.goto("/inbox");
  const note = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Test moths that eat lamplight" }) });
  await note.getByRole("button", { name: "Turn into…" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Type" }).click();
  await page.getByRole("option", { name: "Universe" }).hover();
  await page.mouse.wheel(0, 250);
  await expect(page.getByRole("option", { name: "Creature" })).toBeInViewport();
  await page.getByRole("option", { name: "Creature" }).click();
  await expect(note).toBeHidden();
  await page.goto("/peoples?q=lamplight");
  await page.getByRole("link", { name: /Test moths/ }).click();
  await expect(editor(page)).toContainText("They come at dusk.");
});

test("flag a phrase, find it on the flags page, resolve it", async ({ page }) => {
  await make(page, "term", "Test Flagging");
  await saves(page, async () => { await editor(page).click(); await page.keyboard.type("Uncertain words"); });
  await page.keyboard.press("Control+a");
  await saves(page, async () => {
    await page.getByRole("button", { name: /flag/i }).filter({ visible: true }).last().click();
    await page.getByRole("dialog").getByRole("textbox").fill("Is this true?");
    await page.getByRole("dialog").getByRole("button", { name: /flag/i }).click();
  });
  await expect(editor(page).locator("mark")).toHaveText("Uncertain words");
  await page.goto("/flags");
  const flag = page.getByRole("listitem").filter({ hasText: "Uncertain words" });
  await expect(flag).toContainText("Is this true?");
  await flag.getByRole("button", { name: "Resolve" }).click();
  await expect(flag).toBeHidden();
});

test("trash and bring back", async ({ page }) => {
  await make(page, "term", "Test Discard");
  await page.getByRole("button", { name: "Page menu" }).click();
  await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await expect(page).toHaveURL("/lore");
  await page.goto("/trash");
  await page.getByRole("listitem").filter({ hasText: "Test Discard" }).getByRole("button", { name: "Restore" }).click();
  await expect(page.getByText("Test Discard is back", { exact: true })).toBeVisible();
  await open(page, "Test Discard");
});

test("filters live in the address and can be saved as a view", async ({ page }) => {
  await page.goto("/search");
  await page.getByRole("searchbox", { name: "Search" }).fill("glaz");
  await expect(page).toHaveURL(/q=glaz/);
  await expect(page.getByRole("link", { name: /The Glaziers/ })).toBeVisible();
  await page.getByRole("button", { name: "Save view" }).click();
  await page.getByLabel("Name").fill("Test Glass");
  await page.getByRole("dialog").getByRole("button", { name: "Save view" }).click();
  await page.getByRole("complementary", { name: "Sidebar" }).getByRole("link", { name: "Test Glass" }).click();
  await expect(page.getByRole("searchbox", { name: "Search" })).toHaveValue("glaz");
});

test("a new type with its own fact works on a new page", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "New type" }).click();
  await page.getByLabel("Name").fill("Test Recipe");
  await page.getByRole("button", { name: "Create type" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Test Recipe" })).toBeVisible();
  await page.getByRole("button", { name: "Add a fact" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Oven heat");
  await page.getByRole("button", { name: "Add fact" }).click();
  await expect(page.getByText("Oven heat")).toBeVisible();
  await make(page, "test recipe", "Test Ash Bread");
  await saves(page, () => page.getByRole("textbox", { name: "Oven heat" }).fill("Low"));
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Oven heat" })).toHaveValue("Low");
});

test("focus hides everything but the text, and going elsewhere brings it back", async ({ page }) => {
  await open(page, "Harrowmere");
  await page.getByRole("button", { name: "Focus on the text" }).click();
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeHidden();
  await expect(editor(page)).toBeVisible();
  await page.getByRole("button", { name: "Leave focus" }).click();
  await expect(page.getByRole("complementary", { name: "Sidebar" })).toBeVisible();
});
