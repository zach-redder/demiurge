import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

type Obj = { id: string; entryId: string; shape: string; at: number[]; parentId: string | null; orbit: unknown; points: { on?: string }[]; look: Record<string, unknown> };
const map = async (request: APIRequestContext) => (await (await request.get("/api/map")).json()) as { objects: Obj[]; entries: { id: string; title: string }[]; styles: { id: string; name: string }[]; views: { id: string; name: string; data: { hiddenLayers: string[]; labels: Record<string, string> } }[]; journeys: { id: string; calls: unknown[] }[] };
const change = (request: APIRequestContext, data: unknown) => request.post("/api/map", { data, headers: { origin: "http://localhost:4401" } });
const objectsOf = async (request: APIRequestContext, title: string) => { const m = await map(request), ids = m.entries.filter((e) => e.title === title).map((e) => e.id); return m.objects.filter((o) => ids.includes(o.entryId)); };
const canvas = (page: Page) => page.locator("[data-map]");
const open = async (page: Page, to = "/map") => { await page.goto(to); await expect(page.locator("[data-map] canvas")).toBeVisible(); await expect(page.locator("[data-map] span").filter({ hasText: /\S/ }).first()).toBeVisible(); };
const choose = async (page: Page, name: string) => { const list = page.getByRole("region", { name: "Places" }); if (!(await list.isVisible())) await page.getByRole("button", { name: "Places", exact: true }).click(); await list.getByLabel("Find a place").fill(name); await list.getByRole("button", { name, exact: true }).click(); await expect(page.getByRole("region", { name, exact: true })).toBeVisible(); };
const build = (page: Page) => page.getByRole("button", { name: "Build", exact: true }).click();
const make = async (page: Page, name: string, type: string) => {
  const dialog = page.getByRole("dialog"); await dialog.getByRole("combobox").fill(name); await dialog.getByRole("option", { name: `Create “${name}”` }).click();
  await dialog.getByRole("combobox").fill(type); await dialog.getByRole("option", { name: type, exact: true }).click(); await expect(dialog).toBeHidden();
};
/** Picks a page to add, making it new. */
const add = async (page: Page, name: string, type: string) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await make(page, name, type);
};

test("the map API saves changes, and refuses what makes no sense", async ({ request }) => {
  const m = await map(request), some = m.entries[0], id = randomUUID();
  expect((await change(request, { op: "object.add", id, entryId: some.id, shape: "body", at: [90, 0, 90] })).status()).toBe(200);
  expect((await change(request, { op: "object.save", id, patch: { at: [91, 1, 90] } })).status()).toBe(200);
  expect((await map(request)).objects.find((o) => o.id === id)!.at).toEqual([91, 1, 90]);
  expect((await change(request, { op: "object.save", id, patch: { at: ["far", 1, 2] } })).status()).toBe(400);
  expect((await change(request, { op: "object.save", id: randomUUID(), patch: { at: [1, 1, 1] } })).status()).toBe(404);
  expect((await change(request, { op: "explode" })).status()).toBe(400);
  expect((await change(request, { op: "object.remove", ids: [id] })).status()).toBe(200);
  expect((await map(request)).objects.some((o) => o.id === id)).toBe(false);
});

test("choosing a place shows its card, and the card leads to its page", async ({ page }) => {
  await open(page); await choose(page, "Ostrava Deep");
  const card = page.getByRole("region", { name: "Ostrava Deep", exact: true });
  await expect(card.getByText("31 hours")).toBeVisible(); await expect(card.getByText("has moon")).toBeVisible();
  await card.getByRole("link", { name: "Open the page" }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue("Ostrava Deep");
  await page.getByRole("link", { name: "See it on the map" }).click();
  await expect(page).toHaveURL(/\/map\?e=/); await expect(page.getByRole("region", { name: "Ostrava Deep", exact: true })).toBeVisible();
});

test("a new place can be clicked into space, moved, undone and kept after a reload", async ({ page, request }) => {
  const name = `Test Star ${randomUUID().slice(0, 6)}`;
  await open(page); await build(page); await add(page, name, "Star system");
  await expect(page.getByText(`Click where ${name} goes.`)).toBeVisible();
  const box = (await canvas(page).boundingBox())!; await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.6);
  const card = page.getByRole("region", { name, exact: true }); await expect(card).toBeVisible();
  await expect.poll(async () => (await objectsOf(request, name)).length).toBe(1);
  const across = card.getByLabel("Position: across"), before = await across.inputValue();
  await across.fill("12.5"); await expect.poll(async () => (await objectsOf(request, name))[0].at[0]).toBe(12.5);
  await across.blur(); await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(async () => String((await objectsOf(request, name))[0].at[0])).toBe(String(Number(before)));
  await page.getByRole("button", { name: "Redo", exact: true }).click(); await expect.poll(async () => (await objectsOf(request, name))[0].at[0]).toBe(12.5);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await open(page); await choose(page, name);
});

test("a chosen place can be dragged", async ({ page, request }) => {
  const name = `Test Drag ${randomUUID().slice(0, 6)}`; await open(page); await build(page); await add(page, name, "Star system");
  const box = (await canvas(page).boundingBox())!, x = box.x + box.width * 0.42, y = box.y + box.height * 0.62;
  await page.mouse.click(x, y); await expect(page.getByRole("region", { name, exact: true })).toBeVisible(); await expect.poll(async () => (await objectsOf(request, name)).length).toBe(1);
  const was = (await objectsOf(request, name))[0].at;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y, { steps: 5 }); await page.mouse.move(x + 90, y, { steps: 5 }); await page.mouse.up();
  await expect.poll(async () => (await objectsOf(request, name))[0].at[0]).toBeGreaterThan(was[0] + 1);
});

test("a moon goes round the world it's given, and its page says so", async ({ page, request }) => {
  const name = `Test Moon ${randomUUID().slice(0, 6)}`; await open(page); await build(page); await add(page, name, "Moon");
  await page.getByRole("button", { name: "Put it in the middle" }).click(); const card = page.getByRole("region", { name, exact: true });
  await card.getByLabel("Moves with").click(); await page.getByRole("combobox").last().fill("Low Tannet"); await page.getByRole("option", { name: "Low Tannet" }).click();
  await card.getByRole("switch", { name: "Goes round it" }).click(); await card.getByLabel("Distance").fill("2.5");
  await expect.poll(async () => (await objectsOf(request, name))[0]?.orbit).toMatchObject({ radius: 2.5 });
  await expect(card.getByText("orbits", { exact: true }).or(card.getByText("Orbits", { exact: true })).first()).toBeVisible();
});

test("a path is drawn between places without a mouse, and gets a style", async ({ page, request }) => {
  const name = `Test Way ${randomUUID().slice(0, 6)}`; await open(page); await build(page); await add(page, name, "Path");
  for (const stop of ["Tallow", "Quill"]) { await page.getByRole("button", { name: "Add a place by name" }).click(); await page.getByRole("combobox").last().fill(stop); await page.getByRole("option", { name: stop }).click(); }
  await page.getByRole("button", { name: "Finish" }).click(); const card = page.getByRole("region", { name, exact: true }); await expect(card).toBeVisible();
  await card.getByRole("combobox", { name: "Path style" }).click(); await page.getByRole("option", { name: "Spur" }).click();
  const { styles } = await map(request), spur = styles.find((s) => s.name === "Spur")!.id;
  await expect.poll(async () => { const [o] = await objectsOf(request, name); return [o?.points.filter((p) => p.on).length, (o as unknown as { styleId: string })?.styleId]; }).toEqual([2, spur]);
  await expect(card.getByRole("link", { name: "Quill" })).toBeVisible();
});

test("a view keeps its own layers and names", async ({ page, request }) => {
  const name = `Test Chart ${randomUUID().slice(0, 6)}`; await open(page); await page.getByRole("button", { name: "Views", exact: true }).click();
  await page.getByRole("button", { name: "Save what shows as a view" }).click(); await page.getByRole("dialog").getByLabel("Name").fill(name); await page.getByRole("button", { name: "Save view" }).click();
  await expect(page.getByRole("radio", { name })).toBeChecked();
  await page.getByRole("button", { name: "Layers", exact: true }).click(); await page.getByRole("checkbox", { name: "Guides" }).click();
  await build(page); await choose(page, "Quill"); const card = page.getByRole("region", { name: "Quill", exact: true });
  await card.getByText("Layers and views").click(); await card.getByLabel(`Its name on ${name}`).fill("The Toll Post");
  await expect.poll(async () => { const v = (await map(request)).views.find((x) => x.name === name); return v && [v.data.hiddenLayers, Object.values(v.data.labels)]; }).toEqual([["guides"], ["The Toll Post"]]);
  await page.getByRole("region", { name: "Places" }).getByLabel("Find a place").fill("Toll"); await expect(page.getByRole("button", { name: "The Toll Post", exact: true })).toBeVisible();
});

test("the time bar moves through history", async ({ page }) => {
  await open(page); await page.getByRole("button", { name: "Choose a moment" }).click(); const at = page.getByRole("slider", { name: "Moment" });
  await at.fill("61"); await expect(page.getByText("One fire on one moon")).toBeVisible(); await expect(at).toHaveAttribute("aria-valuetext", /The Kiln Years/);
  await page.getByRole("button", { name: "Later" }).click(); await expect(page.getByText("Nobody would call it a war.")).toBeVisible();
  const was = Number(await at.inputValue()); await page.getByRole("button", { name: "Play through time" }).click(); await expect.poll(async () => Number(await at.inputValue())).toBeGreaterThan(was + 1);
  await page.getByRole("button", { name: "Pause" }).click(); await page.getByRole("button", { name: "Show all of time" }).click(); await expect(page.getByText("All of time at once")).toBeVisible();
});

test("a change made without a connection is kept and sent later", async ({ page, request, context }) => {
  const name = `Test Offline ${randomUUID().slice(0, 6)}`; await open(page); await build(page); await add(page, name, "Star system"); await page.getByRole("button", { name: "Put it in the middle" }).click();
  await expect.poll(async () => (await objectsOf(request, name)).length).toBe(1);
  await context.setOffline(true); await page.getByRole("region", { name, exact: true }).getByLabel("Position: up").fill("7"); await page.waitForTimeout(1500);
  expect((await objectsOf(request, name))[0].at[1]).not.toBe(7);
  await context.setOffline(false); await expect.poll(async () => (await objectsOf(request, name))[0].at[1], { timeout: 15_000 }).toBe(7);
});

test("trashing a page asks about its place, and another page can take it", async ({ page, request }) => {
  const name = `Test Going ${randomUUID().slice(0, 6)}`, next = `Test Staying ${randomUUID().slice(0, 6)}`; await open(page); await build(page); await add(page, name, "Star system"); await page.getByRole("button", { name: "Put it in the middle" }).click();
  await expect.poll(async () => (await objectsOf(request, name)).length).toBe(1); const [{ id, entryId }] = await objectsOf(request, name);
  await page.goto(`/e/${entryId}`); await page.getByRole("button", { name: "Page menu" }).click(); await page.getByRole("menuitem", { name: "Move to trash" }).click();
  await page.getByRole("button", { name: "Give its place to another page" }).click(); await make(page, next, "Star system");
  await expect.poll(async () => (await objectsOf(request, next)).map((o) => o.id)).toEqual([id]);
});

test("a journey's stops can be edited on its page", async ({ page, request }) => {
  const m = await map(request), id = m.entries.find((e) => e.title === "The Margin runs late")!.id, before = m.journeys.find((j) => j.id === id)!.calls.length;
  await page.goto(`/e/${id}`); const stops = page.getByRole("region", { name: "Stops" }); await expect(stops.getByRole("listitem")).toHaveCount(before);
  await stops.getByRole("button", { name: "Add a stop" }).click(); const dialog = page.getByRole("dialog", { name: "Add a stop" }); await dialog.getByRole("button", { name: "Choose a place" }).click();
  await page.getByRole("dialog", { name: "Place" }).getByRole("combobox").fill("Harrowmere"); await page.getByRole("option", { name: /Harrowmere/ }).first().click();
  await dialog.getByRole("button", { name: "Add stop" }).click(); await expect(stops.getByRole("listitem")).toHaveCount(before + 1);
  await stops.getByRole("button", { name: "Remove the stop at Harrowmere" }).click(); await expect(stops.getByRole("listitem")).toHaveCount(before);
});

test("the map can be saved as a picture that isn't blank", async ({ page }) => {
  await open(page); await page.waitForTimeout(500); await page.getByRole("button", { name: "Take it out" }).click();
  const wait = page.waitForEvent("download"); await page.getByRole("menuitem", { name: "Save as a picture" }).click(); const file = await wait;
  expect(file.suggestedFilename()).toBe("map.png");
  const chunks: Buffer[] = []; for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  const png = Buffer.concat(chunks); expect(png.subarray(1, 4).toString()).toBe("PNG");
  const colors = await page.evaluate(async (data) => { const i = new Image(); i.src = `data:image/png;base64,${data}`; await i.decode(); const c = document.createElement("canvas"); c.width = 200; c.height = 120; const x = c.getContext("2d")!; x.drawImage(i, 0, 0, 200, 120); const d = x.getImageData(0, 0, 200, 120).data; const seen = new Set<number>(); for (let k = 0; k < d.length; k += 4) seen.add((d[k] >> 4) * 256 + (d[k + 1] >> 4) * 16 + (d[k + 2] >> 4)); return seen.size; }, png.toString("base64"));
  expect(colors).toBeGreaterThan(20);
});
