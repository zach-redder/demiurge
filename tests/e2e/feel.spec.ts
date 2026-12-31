import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const editor = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true }), title = (page: Page) => page.getByRole("textbox", { name: "Title" });
/** Pictures of the real screens to look at, only when asked for */
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const saved = (page: Page) => expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
const saves = async (page: Page, change: () => Promise<unknown>) => { const answer = page.waitForResponse((r) => r.url().includes("/api/entries/") && r.request().method() === "POST" && r.ok()); await change(); await answer; await saved(page); };
const clean = async (page: Page) => expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 160)}`)).toEqual([]);
async function make(page: Page, type: string, name: string) {
  await page.goto("/lore"); await page.getByRole("button", { name: "Capture an idea" }).waitFor(); await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill(`New ${type}`); await page.getByRole("option", { name: `New ${type}`, exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill(name); await page.getByRole("button", { name: "Create page" }).click(); await expect(title(page)).toHaveValue(name); await expect(editor(page)).toBeVisible();
  return page.url().split("/").at(-1)!.split("?")[0];
}
const lines = ["The kilns had been cold for nine days when the river began to sing.", "Ilse set down the ledger. Nobody else in the hall looked up.", "It was a low note, the kind that sits in the floor before it reaches the ear.", "She had heard it once, the winter her mother left."];
const write = async (page: Page, times = 6) => { await editor(page).click(); for (let i = 0; i < times; i++) for (const l of lines) { await page.keyboard.insertText(`${l} ${l}`); await page.keyboard.press("Enter"); } };
/** How far down the window the caret stands, from 0 to 1 */
const caretAt = (page: Page) => page.evaluate(() => { const r = getSelection()!.getRangeAt(0), box = r.getClientRects()[0] ?? (r.startContainer as HTMLElement).getBoundingClientRect(); return (box.top + box.bottom) / 2 / innerHeight; });

test("focus leaves only the words, keeps the line in the middle, and Escape brings everything back", async ({ page }) => {
  await make(page, "term", "Test Quiet"); await saves(page, () => write(page)); const sidebar = page.getByRole("complementary", { name: "Sidebar" });
  await page.keyboard.press("F9"); await expect(sidebar).toBeHidden(); await expect(page.getByRole("button", { name: "Page menu" })).toBeHidden(); await expect(page.getByLabel("Summary")).toBeHidden(); await expect(editor(page)).toBeFocused();
  await expect.poll(() => caretAt(page)).toBeGreaterThan(0.4); await expect.poll(() => caretAt(page)).toBeLessThan(0.5);
  for (const l of lines) { await page.keyboard.type(l.slice(0, 30)); await page.keyboard.press("Enter"); } await page.keyboard.type("The note went on");
  await expect.poll(() => caretAt(page)).toBeGreaterThan(0.4); await expect.poll(() => caretAt(page)).toBeLessThan(0.5);
  // The rest is dimmed, and the way out fades until the mouse moves.
  const light = (n: number) => editor(page).locator("> p").nth(n).evaluate((e) => getComputedStyle(e).opacity); await expect.poll(() => light(3)).toBe("0.5");
  await expect.poll(() => editor(page).locator("> p.now").evaluate((e) => getComputedStyle(e).opacity)).toBe("1"); await expect.poll(() => page.getByRole("button", { name: "Leave focus" }).evaluate((e) => getComputedStyle(e).opacity)).toBe("0"); await shot(page, "focus");
  await page.mouse.move(300, 300); await page.mouse.move(340, 320); await expect.poll(() => page.getByRole("button", { name: "Leave focus" }).evaluate((e) => getComputedStyle(e).opacity)).toBe("1"); await clean(page);
  // A click puts the caret there without moving the page.
  const other = editor(page).locator("> p").nth((await editor(page).locator("> p").count()) - 3), y = await page.evaluate(() => scrollY); await other.click({ position: { x: 60, y: 8 } }); await page.waitForTimeout(400); expect(await page.evaluate(() => scrollY)).toBe(y);
  await page.keyboard.press("Escape"); await expect(sidebar).toBeVisible(); await expect(page.getByRole("button", { name: "Page menu" })).toBeVisible(); await expect(editor(page).locator(".now")).toHaveCount(0); await saved(page);
});

test("focus on a phone: no keyboard thrown up, a way out in reach, nothing cut off", async ({ browser }) => {
  const context = await browser.newContext({ storageState: ".local/e2e-state.json", viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: "reduce" }), page = await context.newPage();
  await make(page, "term", "Test Quiet Phone"); await write(page, 2); await page.evaluate(() => (document.activeElement as HTMLElement).blur()); await page.getByRole("button", { name: "Focus on the text" }).click();
  await expect(page.getByRole("button", { name: "Leave focus" })).toBeVisible(); await expect(editor(page)).not.toBeFocused(); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375); await shot(page, "focus-phone"); await clean(page);
  await page.getByRole("button", { name: "Leave focus" }).click(); await expect(page.getByRole("button", { name: "Page menu" })).toBeVisible(); await context.close();
});

/** Speech that finishes a sentence when the test says so. */
const voices = (page: Page, list = [{ name: "Microsoft David", lang: "en-US", localService: true }, { name: "Google UK English", lang: "en-GB", localService: false }]) => page.addInitScript((list) => {
  const w = window as unknown as Record<string, unknown>, said: { text: string; rate: number; voice: string }[] = []; let now: { onend?: () => void } | null = null; w.said = said; w.finish = () => { const u = now; now = null; u?.onend?.(); };
  w.SpeechSynthesisUtterance = class { constructor(public text: string) {} };
  Object.defineProperty(window, "speechSynthesis", { value: Object.assign(new EventTarget(), { getVoices: () => list.map((v) => ({ ...v, voiceURI: v.name, default: false })), speak: (u: { text: string; rate: number; voice: { name: string } }) => { said.push({ text: u.text, rate: u.rate, voice: u.voice.name }); now = u as never; }, cancel: () => { now = null; }, resume: () => {} }) });
}, list);
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: { text: string; rate: number; voice: string }[] }).said), finish = (page: Page) => page.evaluate(() => (window as unknown as { finish: () => void }).finish());

test("a page is read aloud sentence by sentence, and can be paused, skipped and stopped", async ({ page }) => {
  await voices(page); await make(page, "term", "Test Heard"); await saves(page, () => write(page, 1)); const player = page.getByRole("region", { name: "Reading aloud" }), marked = editor(page).locator(".spoken");
  await page.getByRole("button", { name: "Read aloud" }).click(); await expect(player).toBeVisible(); await expect(player).toContainText("Test Heard"); await expect(marked).toHaveText(lines[0]); await expect.poll(() => said(page)).toEqual([{ text: lines[0], rate: 1, voice: "Microsoft David" }]); await shot(page, "listen"); await clean(page);
  await finish(page); await finish(page); await expect(marked).toHaveText("Ilse set down the ledger."); await player.getByRole("button", { name: "Pause" }).click(); await finish(page); await expect(marked).toHaveText("Ilse set down the ledger.");
  await player.getByRole("button", { name: "On a sentence" }).click(); await expect(marked).toHaveText("Nobody else in the hall looked up."); await player.getByRole("button", { name: "Play" }).click(); await expect.poll(async () => (await said(page)).at(-1)!.text).toBe("Nobody else in the hall looked up.");
  // Speed holds, and an online voice is only ever the owner's choice.
  await player.getByRole("button", { name: "Speed and voice" }).click(); await page.getByLabel("Speed", { exact: true }).click(); await page.getByRole("option", { name: "1.5 times" }).click(); await expect.poll(async () => (await said(page)).at(-1)).toMatchObject({ rate: 1.5 });
  await page.getByLabel("Voice", { exact: true }).click(); await expect(page.getByRole("option", { name: /Google UK|UK English.*online/ })).toBeVisible(); await page.keyboard.press("Escape"); await page.keyboard.press("Escape");
  // Nothing about reading is written into the text, and leaving the page stops it.
  await expect(player).toBeVisible(); await page.getByRole("complementary", { name: "Sidebar" }).getByRole("link", { name: "Lore" }).click(); await expect(player).toBeHidden(); await page.goBack(); await expect(editor(page)).toBeVisible(); await expect(marked).toHaveCount(0);
  await page.keyboard.press("Alt+r"); await expect(player).toBeVisible(); await expect.poll(async () => (await said(page)).at(-1)).toMatchObject({ rate: 1.5 }); await player.getByRole("button", { name: "Stop reading" }).click(); await expect(player).toBeHidden();
});
test("reading starts where the selection is, and a browser without voices says so", async ({ page, browser }) => {
  await voices(page); await make(page, "term", "Test Heard From"); await write(page, 1); await editor(page).locator("p").nth(2).click({ clickCount: 3 }); await page.getByRole("toolbar", { name: "Format" }).getByRole("button", { name: "Read aloud from here" }).click(); await expect(editor(page).locator(".spoken")).toHaveText(lines[2]);
  const context = await browser.newContext({ storageState: ".local/e2e-state.json" }), silent = await context.newPage(); await voices(silent, []); await make(silent, "term", "Test Unheard"); await write(silent, 1); await silent.keyboard.press("Alt+r"); await expect(silent.getByRole("region", { name: "Reading aloud" })).toContainText("no voices"); await context.close();
});

/** A made-up picture in two colors, as a file */
async function painted(page: Page, top: string, bottom: string) {
  const data = await page.evaluate(([a, b]) => { const c = document.createElement("canvas"); c.width = 1600; c.height = 900; const g = c.getContext("2d")!, l = g.createLinearGradient(0, 0, 0, 900); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, 1600, 900); g.fillStyle = a; g.beginPath(); g.arc(1150, 420, 210, 0, 7); g.fill(); return c.toDataURL("image/png").split(",")[1]; }, [top, bottom]);
  return { name: "painted.png", mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}
const cover = (page: Page) => page.locator("main .cover-light img").filter({ visible: true }), tint = (page: Page) => page.locator("main").filter({ visible: true }).evaluate((e) => getComputedStyle(e).getPropertyValue("--accent").trim());

test("a cover gives its page a face and a color, can be moved and taken away again", async ({ page }) => {
  const id = await make(page, "world", "Test Ossa"), plain = await tint(page); await page.getByRole("button", { name: "Add a cover" }).click();
  await saves(page, async () => page.getByRole("dialog").locator("input[type=file]").setInputFiles(await painted(page, "#c8783c", "#5a2f1a"))); await expect(cover(page)).toBeVisible(); await expect(page.getByRole("dialog")).toBeHidden();
  const warm = await tint(page); expect(warm).toMatch(/^#[0-9a-f]{6}$/); expect(warm).not.toBe(plain); expect(parseInt(warm.slice(1, 3), 16)).toBeGreaterThan(parseInt(warm.slice(5, 7), 16) + 30);
  await page.getByLabel("Summary").fill("A dry world of terraces and wind."); await saved(page); await page.waitForTimeout(1500); await page.mouse.move(5, 500); await shot(page, "cover"); await clean(page);
  await page.getByRole("button", { name: "Page menu" }).click(); await page.getByRole("menuitem", { name: "Move the cover", exact: true }).click(); await saves(page, () => page.getByRole("slider", { name: "Height of the cover picture" }).fill("12")); await shot(page, "cover-move"); await page.getByRole("button", { name: "Done" }).click();
  await page.reload(); await expect(cover(page)).toHaveCSS("object-position", "50% 12%"); expect(await tint(page)).toBe(warm);
  await page.keyboard.press("F9"); await expect(cover(page)).toBeHidden(); await page.keyboard.press("Escape"); await expect(cover(page)).toBeVisible();
  await page.setViewportSize({ width: 375, height: 800 }); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375); await shot(page, "cover-phone"); await clean(page); await page.setViewportSize({ width: 1280, height: 800 });
  await saves(page, async () => { await page.getByRole("button", { name: "Page menu" }).click(); await page.getByRole("menuitem", { name: "Remove the cover" }).click(); }); await expect(cover(page)).toHaveCount(0); await saves(page, () => page.getByRole("button", { name: "Undo" }).click()); await expect(cover(page)).toBeVisible();
  expect((await page.request.get(`/api/entries/${id}`)).status()).toBeLessThan(500);
});

test("Continue on Home goes back to the very line where the writing stopped", async ({ page }) => {
  await make(page, "term", "Test Continue"); await saves(page, () => write(page, 8)); const middle = editor(page).locator("> p").nth(12); await middle.click(); await page.keyboard.press("End"); await saves(page, () => page.keyboard.type(" And then the kiln spoke."));
  await page.getByRole("link", { name: "Home" }).first().click(); const card = page.getByRole("link", { name: /Continue Test Continue/ }); await expect(card).toContainText("And then the kiln spoke."); await page.waitForTimeout(400); await shot(page, "continue"); await clean(page);
  await card.click(); await expect(editor(page)).toBeFocused(); await expect.poll(() => caretAt(page)).toBeGreaterThan(0.4); await expect.poll(() => caretAt(page)).toBeLessThan(0.5); expect(page.url()).not.toContain("#");
  await saves(page, () => page.keyboard.type(" Twice.")); await expect(middle).toContainText("And then the kiln spoke. Twice.");
});

test("Continue opens a scene in its workspace, at the same place", async ({ page, request }) => {
  const { items } = (await (await request.get("/api/search", { params: { q: "The Warden of Cinderwick" } })).json()) as { items: { id: string; title: string }[] }, root = items.find((i) => i.title === "The Warden of Cinderwick")!.id, id = crypto.randomUUID();
  expect((await request.post(`/api/work/${root}`, { data: { op: "part.add", id, parentId: root, type: "scene", title: "Test Continue here" } })).ok()).toBe(true);
  await page.goto(`/e/${root}/work?part=${id}`); const text = page.getByRole("textbox", { name: "Text of Test Continue here" }); await text.click(); await saves(page, () => page.keyboard.type("The lamp went out and nobody lit it."));
  await page.goto("/"); const card = page.getByRole("link", { name: /Continue/ }).filter({ hasText: "Test Continue here" }).first(); await expect(card).toContainText("nobody lit it."); await card.click();
  await expect(page).toHaveURL(new RegExp(`/e/${root}/work`)); await expect(text).toBeFocused(); await page.keyboard.type(" Not yet."); await expect(text).toHaveText("The lamp went out and nobody lit it. Not yet."); await saved(page);
});

test("a card's picture grows into its page, and only when motion is wanted", async ({ page, browser }) => {
  const id = await make(page, "character", "Test Ilse"); await page.getByRole("button", { name: "Page menu" }).click(); await page.getByRole("menuitem", { name: "Add an image" }).click(); await saves(page, async () => page.getByRole("dialog").locator("input[type=file]").setInputFiles(await painted(page, "#6f8fc8", "#1d2a4a")));
  const watch = async (p: Page) => p.evaluate(() => { const w = window as unknown as { seen: string[] }; w.seen = []; const was = document.startViewTransition.bind(document); document.startViewTransition = ((x: never) => { const t = was(x); void t.ready.then(() => { for (const a of document.getAnimations()) { const e = a.effect as KeyframeEffect; if (e.pseudoElement?.includes("face-")) w.seen.push(`${e.pseudoElement} ${e.getTiming().duration}`); } }, () => {}); return t; }) as typeof document.startViewTransition; });
  await page.goto("/characters"); const card = page.locator(`a[href="/e/${id}"]`).last(); await expect(card.locator("img")).toBeVisible(); await shot(page, "card-picture"); await watch(page); await card.click(); await expect(title(page)).toHaveValue("Test Ilse");
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen); expect(seen.some((s) => s.includes(`::view-transition-group(face-${id})`))).toBe(true); expect(seen.every((s) => s.endsWith(" 250"))).toBe(true);
  const still = await browser.newContext({ storageState: ".local/e2e-state.json", reducedMotion: "reduce" }), p = await still.newPage(); await p.goto("/characters"); await p.getByRole("button", { name: "Capture an idea" }).waitFor(); await watch(p); await p.locator(`a[href="/e/${id}"]`).last().click(); await expect(title(p)).toHaveValue("Test Ilse"); expect((await p.evaluate(() => (window as unknown as { seen: string[] }).seen)).every((s) => s.endsWith(" 0"))).toBe(true); await still.close();
});
