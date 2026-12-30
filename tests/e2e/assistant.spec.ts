import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const editor = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true }), title = (page: Page) => page.getByRole("textbox", { name: "Title" }), panel = (page: Page) => page.getByRole("region", { name: "Assistant" });
const NOBODY = "00000000-0000-4000-8000-000000000000";
async function make(page: Page, type: string, name: string) {
  await page.goto("/lore"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(`New ${type}`); await page.getByRole("option", { name: `New ${type}`, exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(name); await page.getByRole("button", { name: "Create page" }).click(); await expect(title(page)).toHaveValue(name); await expect(editor(page)).toBeVisible();
}
const write = async (page: Page, text: string) => { const saved = page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST" && r.ok()); await editor(page).click(); await page.keyboard.type(text); await saved; };

test("nothing is read while writing; editing marks a slip and fixes it", async ({ page }) => {
  const asked: string[] = []; page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/assistant/")) asked.push(r.url()); });
  await make(page, "term", "Test Slips"); await write(page, "They walked into teh dark."); await page.waitForTimeout(500); expect(asked).toEqual([]);
  await page.keyboard.press("Alt+e"); const mark = editor(page).locator(".noted"); await expect(mark).toHaveText("teh", { timeout: 15_000 }); await expect(panel(page).getByText("1 note here")).toBeVisible();
  await mark.click(); const card = page.getByRole("dialog", { name: "Editor’s note" }); await card.getByRole("button", { name: "Apply" }).click(); await expect(editor(page)).toHaveText("They walked into the dark."); await expect(mark).toHaveCount(0);
  await editor(page).click(); await page.keyboard.press("Control+z"); await expect(editor(page)).toHaveText("They walked into teh dark."); await page.keyboard.press("Control+Shift+z"); await expect(editor(page)).toHaveText("They walked into the dark.");
  await page.reload(); await expect(page.getByRole("button", { name: "Editing", exact: true })).toBeVisible(); await page.keyboard.press("Alt+e"); await expect(page.getByRole("button", { name: "Writing", exact: true })).toBeVisible();
});

test("a close read finds contradictions and fluff, by keyboard, and dismissing can be undone", async ({ page }) => {
  await make(page, "term", "Test Moons"); await write(page, "Under two moons it was very very cold."); await page.keyboard.press("Alt+e");
  await panel(page).getByRole("button", { name: "Read this closely" }).press("Enter"); await expect(panel(page).getByText("2 notes here")).toBeVisible({ timeout: 20_000 }); await expect(panel(page).getByText("It moves well. Look at the sky first.")).toBeVisible();
  await panel(page).getByRole("button", { name: "Cut it" }).press("Enter"); await expect(editor(page)).toHaveText("Under two moons it was cold.");
  await panel(page).getByRole("button", { name: "Dismiss" }).press("Enter"); await expect(panel(page).getByText("Nothing to point out.")).toBeVisible(); await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect(panel(page).getByText("1 note here")).toBeVisible();
  await expect(editor(page)).toHaveText("Under two moons it was cold."); expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
});

test("a name that has a page is linked in one press", async ({ page }) => {
  await make(page, "term", "Test Naming"); await write(page, "The road runs past Harrowmere at night."); await page.keyboard.press("Alt+e");
  await panel(page).getByRole("button", { name: "Link Harrowmere" }).click({ timeout: 10_000 }); await expect(editor(page).getByRole("link", { name: "Harrowmere" })).toBeVisible(); await expect(panel(page).getByRole("button", { name: "Link Harrowmere" })).toHaveCount(0);
});

test("questions are answered with links to pages, and stay while looking at one", async ({ page }) => {
  await page.goto("/"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); await page.keyboard.press("Alt+a");
  await panel(page).getByLabel("Your question").fill("What is known about Harrowmere?"); await page.keyboard.press("Enter"); await expect(panel(page).getByText("Your notes answer that on this page")).toBeVisible({ timeout: 15_000 });
  await panel(page).getByRole("article").getByRole("link", { name: "Harrowmere" }).click(); await expect(title(page)).toHaveValue("Harrowmere"); await expect(panel(page).getByRole("heading", { name: "What is known about Harrowmere?" })).toBeVisible();
});

test("ideas and proposed pages stay proposals until they're accepted", async ({ page, request }) => {
  await make(page, "term", "Test Openings"); await write(page, "They came through Ossery Gate."); await page.keyboard.press("Alt+a"); await page.getByRole("tab", { name: "Ideas" }).click();
  await panel(page).getByLabel("Your answer").fill("Because nobody asked."); await panel(page).getByRole("button", { name: "Keep in the Inbox" }).first().click(); await expect(page.getByText("It’s in your Inbox").first()).toBeVisible();
  await panel(page).getByRole("button", { name: "Find openings" }).click(); await expect(panel(page).getByText("The quiet one")).toBeVisible({ timeout: 15_000 });
  await panel(page).getByRole("button", { name: "Look for new names" }).click(); await expect(panel(page).getByLabel("Name", { exact: true })).toHaveValue("Ossery Gate", { timeout: 15_000 });
  const found = async () => ((await (await request.get("/api/search?q=Ossery%20Gate")).json()) as { items: { title: string }[] }).items.filter((i) => i.title === "Ossery Gate").length; expect(await found()).toBe(0);
  await panel(page).getByRole("button", { name: "Make the page" }).click(); await expect.poll(found).toBe(1);
  await panel(page).getByRole("button", { name: "Draft a description" }).click(); await expect(panel(page).getByLabel("Description of the picture")).toHaveValue("A low sun over a still harbor.", { timeout: 15_000 });
});

test("names follow ones the owner likes, and become a page", async ({ page }) => {
  await page.goto("/names"); const like = page.getByLabel("Names to sound like"); await expect(page.getByRole("button", { name: "More names" })).toBeVisible();
  for (const n of ["Velmora", "Thessaly", "Orlanthe", "Marisel", "Caldera", "Selwyn"]) { await like.fill(n); await like.press("Enter"); }
  const list = page.getByRole("region", { name: "Names" }).getByRole("listitem"); await expect(list.first()).toBeVisible(); const first = await list.first().innerText(); await page.getByRole("button", { name: "More names" }).click(); await expect(list.first()).not.toHaveText(first);
  await page.getByRole("button", { name: "Ask Claude" }).click(); await expect(page.getByText("The same soft ending.")).toBeVisible({ timeout: 15_000 }); expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("button", { name: "Use Velloran" }).click(); await expect(title(page)).toHaveValue("Velloran");
});

test("home brings two pages together", async ({ page }) => { await page.goto("/"); await expect(page.getByRole("heading", { name: "Two pages that have never met" })).toBeVisible(); await page.getByRole("button", { name: "Two others" }).click(); await expect(page.getByLabel("Your answer")).toBeVisible(); });

test("settings show what was spent and keep a new limit", async ({ page }) => {
  await page.goto("/settings?tab=assistant"); await expect(page.getByRole("heading", { name: "Claude is connected" })).toBeVisible(); const limit = page.getByLabel(/Most to spend/); await limit.fill("abc"); await expect(page.getByText("Enter an amount from 0 to 1000.")).toBeVisible();
  await limit.fill("25"); await page.getByRole("button", { name: "Save limit" }).click(); await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible(); await page.reload(); await expect(limit).toHaveValue("25");
});

test("the assistant's API refuses what it can't use, and strangers", async ({ request, playwright, baseURL }) => {
  const post = (job: string, data: unknown) => request.post(`/api/assistant/${job}`, { data });
  for (const [job, data] of [["proofread", {}], ["check", { id: "x" }], ["ask", { question: "" }], ["settings", { model: "other" }], ["settle", { id: NOBODY, status: "gone" }], ["names", { typeIds: ["x"], kind: "" }]] as const) expect((await post(job, data)).status(), job).toBe(400);
  expect((await post("nonsense", {})).status()).toBe(404); expect((await post("proofread", { id: NOBODY })).status()).toBe(404); expect((await request.get("/api/assistant/status")).status()).toBe(200);
  const stranger = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  for (const url of ["/api/assistant/status", "/api/assistant/named", "/api/names?type=x", "/api/pair"]) expect((await stranger.get(url)).status(), url).toBe(401);
  expect((await stranger.post("/api/assistant/ask", { data: { question: "Hello" } })).status()).toBe(401); await stranger.dispose();
});
