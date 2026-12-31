import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import type { BoardData } from "../../src/server/world/board";
import { png } from "../helpers/png";

const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const stage = (page: Page) => page.getByRole("application", { name: /^Idea board/ });
const saved = (page: Page) => expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
const saves = async (page: Page, change: () => Promise<unknown>) => { const answer = page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST" && r.ok()); await change(); await answer; await saved(page); };
const clean = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
const read = async (r: APIRequestContext, id: string) => (await (await r.get(`/api/board/${id}`)).json()) as BoardData;
const idOf = (page: Page) => page.url().split("/e/")[1].split("/")[0];
async function make(page: Page, name: string) {
  await page.goto("/lore"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("New idea board"); await page.getByRole("option", { name: "New idea board", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(name); await page.getByRole("button", { name: "Create page" }).click();
  await expect(page).toHaveURL(/\/board$/); await expect(stage(page)).toBeVisible(); await expect(page.getByRole("textbox", { name: "Name of the board" })).toHaveValue(name); return idOf(page);
}
const card = (page: Page, name: string) => stage(page).locator("[data-card]").filter({ hasText: name });
const center = async (page: Page, name: string) => { const b = (await card(page, name).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, ...{ w: b.width, h: b.height } }; };
const drag = async (page: Page, from: { x: number; y: number }, to: { x: number; y: number }) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 }); await page.mouse.move(to.x, to.y, { steps: 4 }); await page.mouse.up(); };
const note = async (page: Page, text: string, at: { x: number; y: number }) => { await page.mouse.dblclick(at.x, at.y); await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused(); await page.keyboard.type(text); await page.keyboard.press("Escape"); await expect(card(page, text)).toBeVisible(); };
/** A new page, made from the board itself */
const newPage = async (page: Page, name: string, to: { x: number; y: number }) => {
  await stage(page).focus(); await page.keyboard.press("p"); await page.getByRole("combobox").fill(name); await page.getByRole("option", { name: `Create “${name}”` }).click(); await page.getByRole("option", { name: "Character", exact: true }).click();
  await expect(card(page, name)).toBeVisible(); await drag(page, await center(page, name), to); await page.keyboard.press("Escape");
};
const join = async (page: Page, from: string, to: string) => { await card(page, from).click(); await page.getByRole("button", { name: "Draw a line", exact: true }).last().click(); await card(page, to).click(); await expect(page.getByRole("region", { name: "Idea for a connection" })).toBeVisible(); };

test("notes, pages and lines are put down, moved, kept, and taken back", async ({ page, request }) => {
  const id = await make(page, "Test Threads"); await shot(page, "board-empty"); await clean(page);
  await note(page, "Who lit the kilns?", { x: 520, y: 300 }); await note(page, "The ninth day", { x: 900, y: 300 });
  const before = await center(page, "The ninth day"); await saves(page, () => drag(page, before, { x: before.x + 60, y: before.y + 200 })); const after = await center(page, "The ninth day"); expect(after.x - before.x).toBeCloseTo(60, 0); expect(after.y - before.y).toBeCloseTo(200, 0);
  await join(page, "Who lit the kilns?", "The ninth day"); await expect(page.getByRole("textbox", { name: /What might connect/ })).toBeFocused(); await saves(page, () => page.keyboard.type("same night?")); await expect(page.getByText("Only two different pages")).toBeVisible(); await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /^Idea: .*same night\?$/ })).toBeVisible(); let now = (await read(request, id)).board!; expect(now.cards).toHaveLength(2); expect(now.lines).toMatchObject([{ label: "same night?" }]);
  // Taking a card away takes its lines, and one step back brings both.
  await card(page, "The ninth day").click(); await saves(page, () => page.keyboard.press("Delete")); now = (await read(request, id)).board!; expect([now.cards.length, now.lines.length]).toEqual([1, 0]);
  await saves(page, () => page.keyboard.press("Control+z")); now = (await read(request, id)).board!; expect([now.cards.length, now.lines.length]).toEqual([2, 1]);
  // A note nobody wrote in leaves nothing behind.
  await page.mouse.dblclick(600, 640); await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused(); await page.keyboard.press("Escape"); await expect(stage(page).locator("[data-card]")).toHaveCount(2);
  await page.reload(); await expect(card(page, "The ninth day")).toBeVisible(); await expect(page.getByRole("button", { name: /^Idea: .*same night\?$/ })).toBeVisible();
});

test("a line that turns out to be true becomes a real connection, and can be undone", async ({ page, request }) => {
  const id = await make(page, "Test Truths"); await newPage(page, "Test Maro", { x: 450, y: 300 }); await newPage(page, "Test Sefa", { x: 950, y: 480 });
  await join(page, "Test Maro", "Test Sefa"); await page.keyboard.type("knows"); await page.getByRole("button", { name: /Test Maro is/ }).click(); await page.getByPlaceholder("Search", { exact: true }).fill("related to"); await page.getByRole("option", { name: "related to", exact: true }).click(); await shot(page, "board-line"); await clean(page);
  await saves(page, () => page.getByRole("button", { name: "Make it real" }).click()); await expect(page.getByText("Now it’s true")).toBeVisible(); const real = page.getByRole("button", { name: /^Connection: .*related to$/ }); await expect(real).toBeVisible(); await expect(page.getByRole("button", { name: /^Idea:/ })).toHaveCount(0); await shot(page, "board-real");
  let now = await read(request, id); expect(now.real).toMatchObject([{ name: "related to", manual: true }]); expect(now.board!.lines).toEqual([]);
  // Stepping back never brings a guess back beside the fact.
  await stage(page).focus(); await page.keyboard.press("Control+z"); await expect(page.getByRole("button", { name: /^Idea:/ })).toHaveCount(0); await page.keyboard.press("Control+Shift+z");
  await page.getByRole("button", { name: "Undo", exact: true }).last().click(); await expect(real).toHaveCount(0); await expect(page.getByRole("button", { name: /^Idea: .*knows$/ })).toBeVisible(); await saved(page); await expect.poll(async () => (await read(request, id)).board!.lines.length).toBe(1); expect((await read(request, id)).real).toEqual([]);
  // Made again, it shows on the page itself and can be taken away from the board.
  await page.getByRole("button", { name: /^Idea: .*knows$/ }).click(); await page.getByRole("button", { name: /Test Maro is/ }).click(); await page.getByPlaceholder("Search", { exact: true }).fill("related to"); await page.getByRole("option", { name: "related to", exact: true }).click(); await page.getByRole("button", { name: "Make it real" }).click(); await expect(real).toBeVisible();
  now = await read(request, id); const links = (await (await request.get(`/api/entries/${now.real[0].from}?card`)).text()); expect(links).toContain("Test Sefa");
  await page.getByRole("button", { name: "Known connections" }).click(); await expect(real).toHaveCount(0); await page.getByRole("button", { name: "Known connections" }).click(); await real.click(); await page.getByRole("button", { name: "Remove the connection" }).click(); await expect(real).toHaveCount(0); expect((await read(request, id)).real).toEqual([]);
  await page.getByRole("status").or(page.getByRole("listitem")).filter({ hasText: "The connection is gone" }).first().getByRole("button", { name: "Undo" }).click(); await expect(real).toBeVisible(); expect((await read(request, id)).real).toMatchObject([{ name: "related to", id: now.real[0].id }]);
});

test("pictures and text can be dropped in or pasted, and cards travel between boards", async ({ page, request }) => {
  const id = await make(page, "Test Drops"), bytes = [...png(240, 160)];
  await saves(page, () => stage(page).evaluate((el, data) => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(data)], "dunes.png", { type: "image/png" })); el.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: d, clientX: 700, clientY: 400 })); }, bytes));
  let now = (await read(request, id)).board!; expect(now.cards).toMatchObject([{ t: "picture", w: 320, h: 213 }]);
  const paste = (text: string) => page.evaluate((t) => { const d = new DataTransfer(); d.setData("text/plain", t); document.body.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: d })); }, text);
  await page.keyboard.press("Escape"); await saves(page, () => paste("A bell nobody rings")); await expect(card(page, "A bell nobody rings")).toBeVisible();
  // A picture keeps its shape when it's made wider.
  const pic = stage(page).locator("[data-card][aria-roledescription=picture]"); await pic.click(); const grip = (await pic.locator("[data-size]").boundingBox())!; await saves(page, () => drag(page, { x: grip.x + 8, y: grip.y + 8 }, { x: grip.x + 88, y: grip.y + 8 })); now = (await read(request, id)).board!; const p = now.cards.find((c) => c.t === "picture")!; expect(p.w).toBeGreaterThan(330); expect(Math.abs((p.t === "picture" ? p.h : 0) / p.w - 2 / 3)).toBeLessThan(0.01);
  await page.keyboard.press("Control+a"); const copied = await page.evaluate(() => { const d = new DataTransfer(); document.body.dispatchEvent(new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: d })); return Object.fromEntries(d.types.map((t) => [t, d.getData(t)])); });
  const other = await make(page, "Test Drops Two"); await saves(page, () => page.evaluate((all) => { const d = new DataTransfer(); for (const [t, v] of Object.entries(all)) d.setData(t, v); document.body.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: d })); }, copied)); expect((await read(request, other)).board!.cards).toHaveLength(2);
});

test("a note becomes a page in its place, and keeps its lines", async ({ page, request }) => {
  const id = await make(page, "Test Becoming"); await note(page, "Test Orrin Vale", { x: 520, y: 300 }); await note(page, "Lost the ledger", { x: 950, y: 460 }); await join(page, "Test Orrin Vale", "Lost the ledger"); await page.keyboard.press("Escape");
  await card(page, "Test Orrin Vale").click(); await page.getByRole("button", { name: "Make it a page" }).click(); await expect(page.getByRole("combobox")).toHaveValue("Test Orrin Vale"); await page.getByRole("option", { name: "Create “Test Orrin Vale”" }).click(); await saves(page, () => page.getByRole("option", { name: "Character", exact: true }).click());
  const now = await read(request, id); expect(now.board!.cards.map((c) => c.t).sort()).toEqual(["note", "page"]); expect(now.board!.lines).toHaveLength(1); expect(now.pages.map((p) => p.title)).toEqual(["Test Orrin Vale"]);
});

test("everything works from the keyboard", async ({ page, request }) => {
  const id = await make(page, "Test Keys"); await stage(page).focus(); await page.keyboard.press("n"); await page.keyboard.type("First"); await page.keyboard.press("Control+Enter"); await stage(page).focus(); await page.keyboard.press("n"); await page.keyboard.type("Second"); await page.keyboard.press("Control+Enter");
  await card(page, "First").focus(); await page.keyboard.press("Tab"); await page.keyboard.press("Shift+Tab"); await expect(card(page, "First")).toHaveAttribute("aria-label", /chosen/); const was = await center(page, "First"); await page.keyboard.press("Shift+ArrowUp"); await expect.poll(async () => Math.round((await center(page, "First")).y - was.y)).toBeLessThan(-20);
  await page.keyboard.press("l"); await card(page, "Second").focus(); await page.keyboard.press("Enter"); await expect(page.getByRole("textbox", { name: /What might connect/ })).toBeFocused(); await saves(page, () => page.keyboard.type("then")); await page.keyboard.press("Escape"); await expect(stage(page)).toBeFocused();
  expect((await read(request, id)).board!.lines).toMatchObject([{ label: "then" }]); await card(page, "First").focus(); await page.keyboard.press("Enter"); await expect(page.getByRole("textbox", { name: "Note" })).toBeFocused(); await page.keyboard.press("Escape");
});

test("nothing is lost offline, or when two tabs have the same board open", async ({ page, context, request }) => {
  const id = await make(page, "Test Two Tabs"); await saves(page, () => note(page, "From before", { x: 520, y: 300 }));
  const other = await context.newPage(); await other.goto(`/e/${id}/board`); await expect(card(other, "From before")).toBeVisible(); await saves(other, () => note(other, "From the other tab", { x: 900, y: 520 }));
  await note(page, "From this tab", { x: 900, y: 300 }); await expect(page.getByRole("alert").filter({ hasText: "This board changed somewhere else" })).toBeVisible(); await saves(page, () => page.getByRole("button", { name: "Save mine on top" }).click()); expect((await read(request, id)).board!.cards).toHaveLength(2); await other.close();
  await context.setOffline(true); await note(page, "Written offline", { x: 520, y: 560 }); await expect(page.getByRole("banner").getByText("Not saving")).toBeVisible(); await context.setOffline(false); await expect.poll(async () => (await read(request, id)).board!.cards.length, { timeout: 20_000 }).toBe(3);
});

test("a board opens as a board, its page is one step behind it, and the trash gives it back", async ({ page, request }) => {
  const id = await make(page, "Test Behind"); await saves(page, () => note(page, "One thing", { x: 520, y: 300 })); await page.goto(`/e/${id}`); await expect(page).toHaveURL(`/e/${id}/board`);
  await page.getByRole("button", { name: "Board menu" }).click(); await page.getByRole("menuitem", { name: "About this board" }).click(); await expect(page.getByText("1 thing on it")).toBeVisible(); await page.getByRole("link", { name: "Open the board" }).click(); await expect(card(page, "One thing")).toBeVisible();
  await page.getByRole("button", { name: "Board menu" }).click(); await page.getByRole("menuitem", { name: "Move to trash" }).click(); await expect(page).toHaveURL("/workshop"); await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect(page).toHaveURL(`/e/${id}/board`); await expect(card(page, "One thing")).toBeVisible(); expect((await read(request, id)).board!.cards).toHaveLength(1);
});

test("on a phone: everything in reach, one finger moves the view, nothing cut off", async ({ browser }) => {
  const context = await browser.newContext({ storageState: ".local/e2e-state.json", viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" }), page = await context.newPage(); await make(page, "Test Pocket Board");
  await page.getByRole("button", { name: "Add a note" }).tap(); await page.keyboard.type("Held in one hand"); await page.getByRole("button", { name: "Show all of it" }).tap(); await expect(card(page, "Held in one hand")).toBeVisible(); await saved(page);
  await card(page, "Held in one hand").tap(); await expect(page.getByRole("button", { name: "Make it a page" })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375); await shot(page, "board-phone"); await clean(page); await context.close();
});

test("a big board stays quick to move around", async ({ page, request }) => {
  const id = await make(page, "Test Big Board"), cards = Array.from({ length: 400 }, (_, i) => ({ id: crypto.randomUUID(), t: "note", at: [(i % 20) * 280, Math.floor(i / 20) * 160], w: 224, text: `Note ${i}`, accent: null })), lines = cards.slice(1, 300).map((c, i) => ({ id: crypto.randomUUID(), from: cards[i].id, to: c.id, label: "" }));
  const { version } = await read(request, id); expect((await request.post(`/api/entries/${id}`, { data: { version, patch: { board: { cards, lines } }, links: {} } })).ok()).toBe(true); await page.reload(); await expect(card(page, "Note 399")).toBeVisible();
  const slow = await page.evaluate(async () => { const el = document.querySelector("[data-board]")!, r = el.getBoundingClientRect(), gaps: number[] = []; let last = performance.now(); for (let i = 0; i < 40; i++) { el.dispatchEvent(new WheelEvent("wheel", { deltaY: i % 2 ? 40 : -40, clientX: r.x + 400, clientY: r.y + 300, bubbles: true, cancelable: true })); await new Promise(requestAnimationFrame); const now = performance.now(); gaps.push(now - last); last = now; } return gaps.sort((a, b) => a - b)[Math.floor(gaps.length * 0.9)]; });
  test.info().annotations.push({ type: "frame", description: `${slow.toFixed(1)} ms` }); expect(slow).toBeLessThan(50);
});
