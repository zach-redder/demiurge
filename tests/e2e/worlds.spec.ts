import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { png } from "../helpers/png";

const headers = { origin: "http://localhost:4401" }, NOBODY = "00000000-0000-4000-8000-000000000000";
const idOf = async (request: APIRequestContext, title: string) => ((await (await request.get("/api/search", { params: { q: title } })).json()).items as { id: string; title: string }[]).find((i) => i.title === title)!.id;
const saved = (page: Page) => expect(page.locator("[role=status]:visible", { hasText: /^Saved$/ })).toBeVisible();
type Item = { id: string; t: string; points?: number[][]; at?: number[]; size?: number; turn?: number; w?: number; h?: number; file?: string | null; entryId?: string };
type Chart = { drawing: { size: number[]; ground: { file: string | null }; layers: { id: string; name: string; items: Item[] }[] } | null; pages: { id: string }[] };
const chart = async (request: APIRequestContext, id: string) => (await (await request.get(`/api/chart/${id}`)).json()) as Chart;
const items = async (request: APIRequestContext, id: string) => (await chart(request, id)).drawing?.layers.flatMap((l) => l.items) ?? [];
const entry = async (request: APIRequestContext, id: string) => (await request.get(`/api/entries/${id}?full`)).json();
const picture = (name: string, w: number, h: number) => ({ name, mimeType: "image/png", buffer: Buffer.from(png(w, h)) });

/** A new map of Ostrava Deep, opened on its empty start page. */
const startMap = async (page: Page, request: APIRequestContext) => {
  await page.goto(`/e/${await idOf(request, "Ostrava Deep")}`); await page.getByRole("button", { name: "Draw a map" }).click();
  await expect(page.getByRole("heading", { name: "What is this a map of?" })).toBeVisible(); return page.url().split("/e/")[1].split("/")[0];
};
const board = (page: Page) => page.getByRole("application");
const spot = async (page: Page, x: number, y: number) => { const b = (await board(page).boundingBox())!; return [b.x + b.width * x, b.y + b.height * y] as const; };
const drag = async (page: Page, from: readonly [number, number], to: readonly [number, number]) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up(); };
const placeSymbol = async (page: Page, x = 0.4, y = 0.5) => { await page.getByRole("button", { name: "Symbol", exact: true }).click(); await page.mouse.click(...(await spot(page, x, y))); };

test("the chart API reads a map, and refuses a broken one", async ({ request }) => {
  const id = await idOf(request, "Kiln Country"), c = await chart(request, id), before = await entry(request, id), pins = c.drawing!.layers.flatMap((l) => l.items).filter((i) => i.t === "pin");
  expect(pins.length).toBeGreaterThan(0); expect(pins.every((p) => c.pages.some((x) => x.id === p.entryId))).toBe(true);
  expect((await request.get(`/api/chart/${NOBODY}`)).status()).toBe(404); expect((await request.get("/api/chart/nonsense")).status()).toBe(400);
  for (const drawing of [{ nonsense: true }, { ...c.drawing, layers: [{ ...c.drawing!.layers[0], items: [{ t: "explosion" }] }] }]) expect((await request.post(`/api/entries/${id}`, { headers, data: { version: before.version, patch: { drawing } } })).status()).toBe(400);
  expect((await entry(request, id)).version).toBe(before.version);
});

test("a map drawn from a world's page is kept, undone, redone and shown on that page", async ({ page, request }) => {
  const id = await startMap(page, request); await page.getByRole("button", { name: /^Region/ }).click(); await expect(board(page)).toBeVisible();
  await placeSymbol(page); await placeSymbol(page, 0.5, 0.6); await expect.poll(async () => (await items(request, id)).length).toBe(2);
  await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect.poll(async () => (await items(request, id)).length).toBe(1);
  await page.getByRole("button", { name: "Redo", exact: true }).click(); await expect.poll(async () => (await items(request, id)).length).toBe(2);
  await saved(page); await page.reload(); await expect(board(page)).toBeVisible(); await page.getByRole("tab", { name: "Layers" }).click(); expect((await items(request, id)).length).toBe(2);
  await page.goto(`/e/${await idOf(request, "Ostrava Deep")}`); await expect(page.getByRole("region", { name: "Maps" }).getByRole("link", { name: /Map of Ostrava Deep/ }).first()).toBeVisible();
});

test("a symbol can be resized and turned by its handles", async ({ page, request }) => {
  const id = await startMap(page, request); await page.getByRole("button", { name: /^City/ }).click(); await expect(board(page)).toBeVisible();
  await placeSymbol(page); await page.keyboard.press("v"); await page.mouse.click(...(await spot(page, 0.4, 0.5)));
  const at = async (corner: string) => { const b = (await page.locator(`[data-corner=${corner}]`).boundingBox())!; return [b.x + b.width / 2, corner === "turn" ? b.y + 14 : b.y + b.height / 2] as const; };
  await expect.poll(async () => (await items(request, id)).length).toBe(1); const [before] = await items(request, id);
  const se = await at("se"); await drag(page, se, [se[0] + 60, se[1] + 60]); await expect.poll(async () => (await items(request, id))[0].size).toBeGreaterThan(before.size!);
  const turn = await at("turn"); await drag(page, turn, [turn[0] + 90, turn[1] + 90]); await expect.poll(async () => (await items(request, id))[0].turn).not.toBe(before.turn);
});

test("a map can start from a picture, take more pictures, and use a hand-made symbol", async ({ page, request }) => {
  const id = await startMap(page, request); await page.getByRole("button", { name: "Start from a picture" }).click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles(picture("coast.png", 300, 200)); await expect(board(page)).toBeVisible();
  await expect.poll(async () => { const d = (await chart(request, id)).drawing; return d && [d.size, Boolean(d.ground.file)]; }).toEqual([[2400, 1600], true]);
  await page.getByRole("button", { name: "Picture", exact: true }).click(); if (!(await page.getByRole("dialog").isVisible())) await page.mouse.click(...(await spot(page, 0.5, 0.5)));
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles(picture("inset.png", 60, 40)); await expect.poll(async () => (await items(request, id)).map((i) => i.t)).toEqual(["picture"]);
  await page.getByRole("button", { name: "Symbol", exact: true }).click(); await page.getByRole("heading", { name: "Your own" }).locator("..").getByRole("button").last().click();
  await page.getByRole("dialog").locator("input[type=file]").setInputFiles(picture("sigil.png", 32, 32)); await expect(page.getByRole("dialog")).toBeHidden(); await page.mouse.click(...(await spot(page, 0.3, 0.7)));
  await expect.poll(async () => (await items(request, id)).filter((i) => i.t === "symbol" && i.file).length).toBe(1);
});

test("two windows drawing one map don't lose either's work", async ({ page, request }) => {
  const id = await startMap(page, request); await page.getByRole("button", { name: /^World/ }).click(); await expect(board(page)).toBeVisible(); await placeSymbol(page); await expect.poll(async () => (await items(request, id)).length).toBe(1); await saved(page);
  const now = await entry(request, id), mine = (await chart(request, id)).drawing!; expect((await request.post(`/api/entries/${id}`, { headers, data: { version: now.version, patch: { drawing: { ...mine, layers: mine.layers.map((l) => ({ ...l, items: [] })) } } } })).status()).toBe(200);
  await placeSymbol(page, 0.6, 0.6); const alert = page.getByRole("alert").filter({ hasText: "This map changed somewhere else" }); await expect(alert).toBeVisible(); expect(await items(request, id)).toHaveLength(0);
  await alert.getByRole("button", { name: "Save mine on top" }).click(); await expect.poll(async () => (await items(request, id)).length).toBe(2); await expect(alert).toBeHidden();
});

test("a pin links the map to a page, and the page back to the map", async ({ page, request }) => {
  await page.goto(`/e/${await idOf(request, "Kiln Country")}`); await page.getByRole("region", { name: "The map" }).getByRole("button", { name: "Cinderwick" }).click();
  await page.getByRole("link", { name: "Open the page" }).click(); await expect(page.getByRole("textbox", { name: "Title" }).and(page.locator(":visible"))).toHaveValue("Cinderwick"); await expect(page.getByRole("link", { name: /Kiln Country/ }).and(page.locator(":visible")).first()).toBeVisible();
});

test("a world's page gathers what belongs to it", async ({ page, request }) => {
  await page.goto(`/e/${await idOf(request, "Harrowmere")}`);
  await expect(page.getByRole("region", { name: "In space" })).toBeVisible(); const here = page.getByRole("region", { name: "From here", exact: true }); await expect(here.getByRole("link", { name: "Ilse Varnholt" })).toBeVisible();
  await expect(page.getByRole("region", { name: "In and around it" }).getByRole("link", { name: "Cinderwick" })).toBeVisible(); await expect(page.getByRole("region", { name: "Maps" }).getByRole("link", { name: /Kiln Country/ })).toBeVisible();
});

test("a gallery takes pictures, captions and an order, and gives them back", async ({ page, request }) => {
  await page.goto(`/e/${await idOf(request, "Ostrava Deep")}`); const gallery = page.getByRole("region", { name: "Gallery" }), pictures = gallery.locator("li button");
  await gallery.getByRole("button", { name: "Add pictures" }).click(); await page.getByRole("dialog").locator("input[type=file]").setInputFiles([picture("first.png", 21, 20), picture("second.png", 22, 20)]); await expect(pictures).toHaveCount(2);
  await pictures.first().click(); await page.getByRole("dialog").getByRole("textbox", { name: "Caption" }).fill("The rim at dawn"); await page.keyboard.press("Escape"); await expect(gallery.getByRole("button", { name: "Open The rim at dawn" })).toBeVisible();
  await gallery.getByRole("button", { name: "Open The rim at dawn" }).click(); const ordered = page.waitForResponse((r) => r.url().includes("/api/work/") && r.ok()); await page.getByRole("dialog").getByRole("button", { name: "Move later" }).click(); await ordered; await page.keyboard.press("Escape");
  await page.reload(); await expect(pictures).toHaveCount(2); await expect(pictures.last()).toHaveAccessibleName("Open The rim at dawn");
  await pictures.last().click(); await page.getByRole("dialog").getByRole("button", { name: "Take out of the gallery" }).click(); await expect(pictures).toHaveCount(1); await page.getByRole("button", { name: "Undo", exact: true }).click(); await expect(pictures).toHaveCount(2);
});

test("a family tree shows any year, and grows from the page", async ({ page, request }) => {
  await page.goto(`/e/${await idOf(request, "The Orrels")}`); const tree = page.getByRole("region", { name: "Family tree" }), person = (name: string) => tree.locator("li[data-life]", { hasText: name }), year = tree.getByRole("slider", { name: "Year" });
  await expect(tree.locator("li[data-life]")).toHaveCount(10); await expect(person("Bertil Orrel")).toHaveAttribute("data-life", "dead");
  await year.fill("170"); await expect(year).toHaveAttribute("aria-valuetext", /Year 111/); await expect(person("Ilse Varnholt")).toHaveCount(0); await expect(person("Wendeth Orrel")).toContainText("Age 47"); await expect(person("Wendeth Orrel").getByLabel("Leads The Orrels")).toBeVisible();
  await tree.getByRole("button", { name: "All of time" }).click(); await expect(person("Ilse Varnholt")).toBeVisible();
  await tree.getByRole("button", { name: "Add family of Rurik Orrel" }).click(); await page.getByRole("menuitem", { name: "Add a child" }).click();
  const name = `Test Child ${randomUUID().slice(0, 6)}`, dialog = page.getByRole("dialog"); await dialog.getByRole("combobox").fill(name); await dialog.getByRole("option", { name: `Create “${name}”` }).click(); const kind = dialog.getByRole("option", { name: "Character", exact: true }); if (await kind.isVisible().catch(() => false)) await kind.click();
  await expect(person(name)).toBeVisible(); await page.getByRole("button", { name: "Also Liv Varnholt’s child" }).click();
  await page.goto(`/e/${await idOf(request, "Liv Varnholt")}`); await expect(page.getByRole("region", { name: "Relationships" }).and(page.locator(":visible")).getByRole("link", { name }).first()).toBeVisible();
});

test("relationships are drawn, and one can be added", async ({ page, request }) => {
  await page.goto(`/e/${await idOf(request, "Corin Vale")}`); const ties = page.getByRole("region", { name: "Relationships" }); await expect(ties.getByRole("link", { name: /Ilse Varnholt/ }).first()).toBeVisible();
  await ties.getByRole("button", { name: "Add a relationship" }).click(); const dialog = page.getByRole("dialog", { name: "Add a relationship" }); await dialog.getByRole("button", { name: "Person: choose a person" }).click();
  await page.getByRole("dialog", { name: "Who is it?" }).getByRole("combobox").fill("Josse Orrel"); await page.getByRole("option", { name: /Josse Orrel/ }).first().click(); await dialog.getByRole("button", { name: /^Add/ }).last().click();
  await expect(ties.getByRole("link", { name: /Josse Orrel/ }).first()).toBeVisible();
});

test("a lexicon takes a pasted list, finds words by meaning, and links them in text", async ({ page, request }) => {
  const id = await idOf(request, "Marsh Cant"), count = async () => ((await (await request.get(`/api/work/${id}`)).json()).parts as { key: string }[]).filter((p) => p.key === "word").length, before = await count();
  await page.goto(`/e/${id}/work`); await page.getByRole("button", { name: "Paste a list" }).click(); await page.getByRole("textbox", { name: "One word on each line" }).fill("skell = again\ntestrow /TEST-roh/ (n.) = a boat that leaks on purpose\ntestmar - to wait without hope");
  await page.getByRole("button", { name: "Add 2 words" }).click(); await expect.poll(count).toBe(before + 2); await saved(page);
  await page.getByRole("searchbox", { name: "Search the words" }).fill("leaks purpose"); const words = page.getByRole("list", { name: "Words" }).getByRole("listitem"); await expect(words).toHaveCount(1); await expect(words).toContainText("/TEST-roh/"); await expect(words).toContainText("noun");
  await page.getByRole("button", { name: "Change testrow" }).click(); await page.getByRole("textbox", { name: "What it means" }).fill("a boat nobody admits to building"); await saved(page); await page.getByRole("button", { name: "Phrasebook" }).click(); await expect(page.getByRole("list", { name: "Phrases" }).getByRole("listitem")).toHaveCount(3);
  await page.goto(`/e/${await idOf(request, "Banking")}`); const text = page.locator(".ProseMirror:visible").first(); await text.click(); await page.keyboard.press("Control+End"); await page.keyboard.type(" [[testrow"); await expect(page.getByRole("option", { name: /testrow/ }).first()).toBeVisible(); await page.keyboard.press("Enter");
  await text.locator("a[data-mention]", { hasText: "testrow" }).hover(); await expect(page.getByText("a boat nobody admits to building").last()).toBeVisible();
});

test("a pasted list that makes no sense is refused whole", async ({ request }) => {
  const id = await idOf(request, "Marsh Cant"), send = (data: unknown) => request.post(`/api/work/${id}`, { headers, data }), item = { id: randomUUID(), title: "nope", summary: "" };
  for (const data of [{ op: "parts.add", parentId: id, type: "word", items: [] }, { op: "parts.add", parentId: id, type: "word", items: [item, { title: "no id" }] }, { op: "parts.add", parentId: id, type: "word", items: Array.from({ length: 501 }, () => ({ ...item, id: randomUUID() })) }]) expect((await send(data)).status()).toBe(400);
  expect((await send({ op: "parts.add", parentId: NOBODY, type: "word", items: [item] })).status()).toBe(404); expect((await request.get(`/api/entries/${item.id}`)).status()).toBe(404);
});
