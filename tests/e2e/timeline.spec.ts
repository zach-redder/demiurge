import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const find = async (request: APIRequestContext, q: string) => { const { items } = await (await request.get("/api/search", { params: { q } })).json(); return items.find((i: { title: string }) => i.title === q) as { id: string; title: string }; };
const visit = async (page: Page, request: APIRequestContext, name: string) => { const { id } = await find(request, name); await page.goto(`/e/${id}`); await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(name); await expect(page.getByRole("textbox", { name: "Text", exact: true })).toBeVisible(); return id; };
const card = (page: Page, name: string) => page.locator(`[data-piece] button[data-title="${name}"]`);
const panel = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const pieceSaved = (page: Page) => page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST");

/** Makes a piece on the slate, so tests don't share one. */
async function addPiece(page: Page, name: string, year: string, phase: string) {
  await page.goto("/timeline");
  await panel(page, phase).getByRole("button", { name: `Add a piece to ${phase}` }).click();
  const dialog = page.getByRole("dialog", { name: "New piece" });
  await dialog.getByLabel("Title").fill(name);
  await dialog.getByRole("spinbutton", { name: "Release: year" }).fill(year);
  await dialog.getByRole("button", { name: "Add piece" }).click();
  await expect(dialog).toBeHidden();
  await expect(card(page, name)).toBeVisible();
}
async function drag(page: Page, name: string, to: { x: number; y: number }) {
  // Cards slide into place after a change; take hold once it stands still.
  let from = (await card(page, name).boundingBox())!;
  await expect(async () => { const was = from; await page.waitForTimeout(150); from = (await card(page, name).boundingBox())!; expect(from).toEqual(was); }).toPass();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x - 40, to.y, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
}

test("a piece can be added to the slate and dragged to a new date, and back", async ({ page }) => {
  const name = `Test Drag ${test.info().repeatEachIndex}`;
  await page.setViewportSize({ width: 1440, height: 1000 });
  await addPiece(page, name, "2036", "Open Water");
  const home = panel(page, "Open Water");
  await home.scrollIntoViewIfNeeded();
  const box = (await home.boundingBox())!, before = await card(page, name).getAttribute("data-when");
  const answer = pieceSaved(page);
  await drag(page, name, { x: box.x + box.width * 0.8, y: box.y + box.height / 4 });
  await expect(home).toHaveClass(/ring-2/);
  await page.mouse.up();
  expect((await answer).ok()).toBe(true);
  await expect(page.getByText(`${name} moved to 2037`, { exact: true })).toBeVisible();
  await expect(card(page, name)).toHaveAttribute("data-when", "2037");
  const undone = pieceSaved(page);
  await page.getByRole("button", { name: "Undo" }).click();
  await undone;
  await page.reload();
  await expect(card(page, name)).toHaveAttribute("data-when", before!);
});

test("dropping a card on another panel moves it to that phase", async ({ page, request }) => {
  const name = `Test Phase Hop ${test.info().repeatEachIndex}`;
  await page.setViewportSize({ width: 1440, height: 1700 });
  await addPiece(page, name, "2037", "Open Water");
  const target = panel(page, "The Great Kiln");
  await target.scrollIntoViewIfNeeded();
  await card(page, name).scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!, answer = pieceSaved(page);
  await drag(page, name, { x: box.x + box.width / 2, y: Math.max(80, box.y + box.height * 0.8) });
  await page.mouse.up();
  await answer;
  await expect(page.getByText("Now in The Great Kiln", { exact: true })).toBeVisible();
  await expect(target.locator(`[data-title="${name}"]`)).toBeVisible();
  await page.reload();
  await expect(target.locator(`[data-title="${name}"]`)).toBeVisible();
  const { id } = await find(request, name);
  await page.goto(`/e/${id}`);
  await expect(page.getByRole("main").getByRole("link", { name: "The Great Kiln" }).first()).toBeVisible();
});

test("a card opens a quick look, edits from the keyboard, and opens its page on a second click", async ({ page }) => {
  await addPiece(page, "Test Overview", "2036", "Open Water");
  await card(page, "Test Overview").focus();
  await page.keyboard.press("Enter");
  const look = page.getByRole("dialog", { name: "About Test Overview" });
  await expect(look).toBeVisible();
  let answer = pieceSaved(page);
  await look.getByRole("combobox", { name: "Release: season or month" }).click();
  await page.getByRole("option", { name: "Winter", exact: true }).click();
  await answer;
  await expect(card(page, "Test Overview")).toHaveAttribute("data-when", "2036-S4");
  answer = pieceSaved(page);
  await look.getByRole("checkbox", { name: "Headliner" }).click();
  expect((await answer).ok()).toBe(true);
  await page.reload();
  await card(page, "Test Overview").click();
  await expect(look.getByRole("checkbox", { name: "Headliner" })).toBeChecked();
  await card(page, "Test Overview").click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Test Overview");
});

test("the slate filters, zooms and presents", async ({ page }) => {
  await page.goto("/timeline");
  await expect(card(page, "Peat")).toBeVisible();
  await page.getByRole("checkbox", { name: "Headliners only" }).click();
  await expect(card(page, "Peat")).toBeHidden();
  await expect(card(page, "The Warden of Cinderwick")).toBeVisible();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await page.getByRole("radio", { name: "Phase" }).click();
  await expect(panel(page, "First Sparks")).toBeVisible();
  await expect(panel(page, "The Great Kiln")).toBeHidden();
  await page.getByRole("button", { name: "Next phase" }).click();
  await expect(panel(page, "The Great Kiln").getByRole("link", { name: "Bell Week" })).toBeVisible();
  await page.getByRole("radio", { name: "Year" }).click();
  await expect(panel(page, "2031")).toBeVisible();
  await page.getByRole("radio", { name: "Saga" }).click();
  await page.getByRole("button", { name: "Present" }).click();
  const show = page.getByRole("dialog", { name: /^Release slate/ });
  await expect(show.getByRole("heading", { name: "First Sparks" }).last()).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(show.getByText("2 of")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(show).toBeHidden();
});

test("a calendar gives the chronology its eras, lanes and zoom", async ({ page }) => {
  await page.goto("/timeline/story");
  const history = page.getByRole("group", { name: "History of the world" });
  await expect(history.getByRole("link", { name: "The Kiln Years" })).toBeVisible();
  await expect(history.getByRole("button", { name: /^The Sand Quarrel, Year 118 to Year 127, The Kiln Years/ })).toBeVisible();
  const width = () => history.evaluate((el) => el.scrollWidth), before = await width();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect.poll(width).toBeGreaterThan(before);
  await page.reload();
  await expect.poll(width).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Show everything" }).click();
  await expect.poll(width).toBe(before);
  await page.getByRole("combobox", { name: "Lanes" }).click();
  await page.getByRole("option", { name: "By character" }).click();
  await expect(page.getByRole("region", { name: "Ilse Varnholt" })).toBeVisible();
  await page.getByRole("region", { name: "Tamsin Orrel" }).getByRole("button", { name: /^Tamsin Orrel/ }).click();
  await expect(page.getByRole("dialog", { name: "About Tamsin Orrel" }).getByRole("link", { name: "Open page" })).toBeVisible();
});

test("both orders and what the audience knows", async ({ page }) => {
  await page.goto("/timeline/orders");
  await expect(page.getByRole("region", { name: "As released" }).getByRole("listitem").first()).toContainText("Peat");
  await expect(page.getByRole("region", { name: "As it happened" }).getByRole("listitem").first()).toContainText("Sand Table");
  await page.goto("/timeline/audience");
  const until = page.getByRole("slider");
  await until.focus();
  await page.keyboard.press("End");
  await expect(page.getByRole("region").filter({ hasText: "They know" }).or(page.locator("section", { hasText: "They know" })).first()).toContainText("Ilse let the fire go out");
  await page.keyboard.press("Home");
  await expect(page.getByText("Before anything is out")).toBeVisible();
  await expect(page.locator("section", { hasText: "Still hidden" }).last()).toContainText("Ilse let the fire go out");
});

test("a page's dates, stage and changes are saved and restored from history", async ({ page, request }) => {
  const id = await visit(page, request, "The Causeway sinks"), times = page.getByRole("region", { name: "In the world’s time" });
  await times.getByRole("button", { name: /^Ended/ }).click();
  const dialog = page.getByRole("dialog", { name: "Ended" });
  let answer = pieceSaved(page);
  await dialog.getByRole("spinbutton", { name: "Date: year" }).fill("7");
  await answer;
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(times).toContainText("Year 7, The Thaw");
  await times.getByRole("button", { name: "Add a change" }).click();
  const change = page.getByRole("dialog", { name: "Something changes" });
  await change.getByLabel("What changes").fill("Ferries begin");
  await change.getByRole("spinbutton", { name: "When: year" }).fill("7");
  answer = pieceSaved(page);
  await change.getByRole("button", { name: "Add change" }).click();
  await answer;
  await page.reload();
  await expect(times).toContainText("Ferries begin");
  expect((await request.get(`/e/${id}/history`)).ok()).toBe(true);
  await visit(page, request, "A Letter to the Tide");
  answer = pieceSaved(page);
  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Outline" }).click();
  await answer;
  await page.reload();
  await expect(page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Outline" })).toHaveAttribute("aria-pressed", "true");
});

test("a thread gains a beat, loses it, and gets it back", async ({ page, request }) => {
  await visit(page, request, "Who sells the sand");
  await expect(page.getByText("Set up, but never paid off")).toBeVisible();
  await page.getByRole("button", { name: "Add a beat" }).click();
  const dialog = page.getByRole("dialog", { name: "Add a beat" });
  await dialog.getByRole("radio", { name: "Payoff" }).click();
  await dialog.getByRole("button", { name: "Piece" }).click();
  await page.getByRole("combobox").last().fill("Raft Season");
  await page.getByRole("option", { name: /^Raft Season/ }).first().click();
  await dialog.getByRole("button", { name: "Add beat" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Set up, but never paid off")).toBeHidden();
  await page.getByRole("button", { name: "Remove the payoff in Raft Season" }).click();
  await expect(page.getByText("Set up, but never paid off")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Set up, but never paid off")).toBeHidden();
});

test("tasks, commissions and the brief of a piece", async ({ page, request }) => {
  const id = await visit(page, request, "Bellwater");
  await page.getByRole("tab", { name: "Production" }).click();
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByRole("dialog").getByLabel("What needs doing").fill("Test: book the room");
  await page.getByRole("dialog").getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText("Test: book the room")).toBeVisible();
  await page.getByRole("button", { name: "New commission" }).click();
  const dialog = page.getByRole("dialog", { name: "New commission" });
  await dialog.getByLabel("What you’re asking for").fill("Test sleeve art");
  await dialog.getByLabel("Amount").fill("1,250.50");
  await dialog.getByRole("button", { name: "From" }).click();
  await page.getByRole("combobox").last().fill("Juniper");
  await page.getByRole("option", { name: /^Juniper Vantz/ }).first().click();
  await dialog.getByRole("button", { name: "Add commission" }).click();
  await expect(page.getByText("$1,250.50").first()).toBeVisible();
  await page.goto("/production");
  await expect(page.getByText("Test: book the room")).toBeVisible();
  await expect(page.getByText("Test sleeve art")).toBeVisible();
  await page.goto(`/e/${id}/brief`);
  await expect(page.getByText("Test sleeve art")).toBeVisible();
  await expect(page.getByText("1,250")).toBeHidden();
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  await page.getByRole("radio", { name: "Markdown" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Export" }).click();
  expect((await file).suggestedFilename()).toBe("Bellwater brief.md");
});

test("the calendar can be edited", async ({ page }) => {
  await page.goto("/settings/calendar");
  const name = page.getByRole("textbox", { name: "A day is called" });
  await expect(name).toHaveValue("Day");
  await name.fill("Bell");
  await expect(page.getByText(/Bell 3 of Spring/)).toBeVisible();
  await expect(page.getByRole("main").getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Bell");
  await name.fill("Day");
  await expect(page.getByRole("main").getByText("Saved", { exact: true })).toBeVisible();
});

test("coverage names the gaps", async ({ page }) => {
  await page.goto("/coverage");
  await expect(page.locator("section", { hasText: "Places no story visits" }).first()).toContainText("Cinderwick");
  await expect(page.locator("section", { hasText: "Eras without a story" }).last()).toContainText("The Long Kindling");
});

test("dates the site can't read are refused", async ({ request }) => {
  const { id } = await find(request, "The first kiln is lit"), url = `/api/entries/${id}`, { version } = await (await request.get(`${url}?full`)).json();
  for (const times of [{ from: { year: 3 } }, { from: { era: "nope", year: 3 } }, { from: { era: id, year: 1.5 } }, { states: "x" }, { extra: 1 }]) expect((await request.post(url, { data: { version, patch: { times } } })).status(), JSON.stringify(times)).toBe(400);
});
