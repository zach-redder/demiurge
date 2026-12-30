import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { png } from "../helpers/png";

type Part = { id: string; key: string | null; title: string; parentId: string | null };
const idOf = async (request: APIRequestContext, q: string) => ((await (await request.get("/api/search", { params: { q } })).json()).items as { id: string; title: string }[]).find((i) => i.title === q)!.id;
const parts = async (request: APIRequestContext, id: string) => (await (await request.get(`/api/work/${id}`)).json()).parts as Part[];
const op = (request: APIRequestContext, id: string, data: object) => request.post(`/api/work/${id}`, { data });
const saved = (page: Page) => expect(page.getByRole("banner").getByText("Saved", { exact: true })).toBeVisible();
/** A part of its own for a test to write in, so tests don't share text. */
async function part(request: APIRequestContext, piece: string, type: string, title: string) { const root = await idOf(request, piece), id = randomUUID(); expect((await op(request, root, { op: "part.add", id, parentId: root, type, title })).ok()).toBe(true); return { root, id }; }
const text = (page: Page, name: string) => page.getByRole("textbox", { name: `Text of ${name}` });

test("a scene typed in the manuscript survives leaving at once", async ({ page, request }) => {
  const { root, id } = await part(request, "The Warden of Cinderwick", "scene", "Test leaving");
  await page.goto(`/e/${root}/work?part=${id}`); await text(page, "Test leaving").click(); await page.keyboard.type("Typed and left at once.");
  await page.getByRole("link", { name: "Back to the page" }).click(); await expect(page).toHaveURL(`/e/${root}`);
  await expect(async () => expect(JSON.stringify(await (await request.get(`/api/work/${id}?text`)).json())).toContain("Typed and left at once.")).toPass();
});
test("a scene written offline is saved when the connection is back", async ({ page, request, context }) => {
  const { root, id } = await part(request, "The Warden of Cinderwick", "scene", "Test offline scene");
  await page.goto(`/e/${root}/work?part=${id}`); await text(page, "Test offline scene").click(); await context.setOffline(true); await page.keyboard.type("Written without a line out."); await page.waitForTimeout(1500); await context.setOffline(false);
  await expect(async () => expect(JSON.stringify(await (await request.get(`/api/work/${id}?text`)).json())).toContain("without a line out")).toPass({ timeout: 20000 });
});
test("Enter and Tab write a screenplay in the right shape", async ({ page, request }) => {
  const { root, id } = await part(request, "Raft Season", "draft", "Test keys");
  await page.goto(`/e/${root}/work?part=${id}`); await text(page, "Test keys").click();
  await page.keyboard.type("INT. SHED - NIGHT"); await page.keyboard.press("Enter"); await page.keyboard.type("Rain."); await page.keyboard.press("Enter"); await page.keyboard.press("Tab"); await page.keyboard.type("ILSE"); await page.keyboard.press("Enter"); await page.keyboard.type("Listen.");
  await expect(page.getByText("1 page, about 1 minute")).toBeVisible(); await saved(page);
  await expect(async () => {
    const { body } = await (await request.get(`/api/work/${id}?text`)).json(), lines = (body.content as { attrs?: { kind?: string }; content?: { text: string }[] }[]).map((l) => [l.attrs?.kind, l.content?.[0].text]);
    expect(lines).toEqual([["heading", "INT. SHED - NIGHT"], ["action", "Rain."], ["character", "ILSE"], ["dialogue", "Listen."]]);
  }).toPass();
});
test("a card shows on its face what's typed beside it", async ({ page, request }) => {
  const { root, id } = await part(request, "Wick and Weather", "card", "Test Lantern");
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(`/e/${root}/work?part=${id}`); await page.getByRole("textbox", { name: "Rules text" }).fill("Draw two."); await page.keyboard.press("Tab");
  await expect(page.getByRole("article", { name: "Card: Test Lantern" })).toContainText("Draw two."); await saved(page);
  await page.reload(); await expect(page.getByRole("article", { name: "Card: Test Lantern" })).toContainText("Draw two.");
});
test("a picture uploaded to a sheet is approved, and the prompt asks for it", async ({ page, request }) => {
  const id = await idOf(request, "Tamsin Orrel");
  await page.goto(`/e/${id}/work`); await page.getByRole("button", { name: "Start the sheet" }).click(); await page.getByRole("button", { name: "Add pictures" }).first().click();
  const dialog = page.getByRole("dialog"); await dialog.locator("input[type=file]").setInputFiles({ name: "test-tamsin.png", mimeType: "image/png", buffer: Buffer.from(png(40, 30)) });
  const add = dialog.getByRole("button", { name: /^(Add|Use)/ }).last(); if (await add.isVisible().catch(() => false)) await add.click();
  await expect(page.getByText("Match the attached reference images.")).toBeVisible(); await saved(page);
  const look = await (await request.get(`/api/prompt/${id}`)).json(); expect(look.sheet.pictures).toHaveLength(1); expect(look.guide.title).toBe("How this world looks");
});
test("parts are moved, copied, removed and brought back over the API", async ({ request }) => {
  const root = await idOf(request, "Sand Table"), a = randomUUID(), b = randomUUID(), at = async (): Promise<string[]> => (await parts(request, root)).filter((p) => [a, b].some((x) => x === p.id)).map((p) => p.id);
  const add = { op: "part.add", id: a, parentId: root, type: "component", title: "Test cubes" };
  expect((await op(request, root, add)).ok()).toBe(true); expect((await op(request, root, add)).ok(), "sent twice, made once").toBe(true); expect(await at()).toEqual([a]);
  await op(request, root, { op: "part.copy", id: a, newId: b, title: "Test cubes copy" }); expect((await at()).sort()).toEqual([a, b].sort());
  await op(request, root, { op: "part.remove", id: a }); expect(await at()).toEqual([b]); await op(request, root, { op: "part.restore", id: a }); expect(await at()).toHaveLength(2);
  expect((await op(request, root, { op: "part.move", id: root, parentId: a, index: 0 })).ok(), "a piece can't go inside itself").toBe(false);
  expect((await op(request, root, { op: "part.add", id: "nope" })).status()).toBe(400); expect((await op(request, root, { ...add, id: randomUUID(), parentId: randomUUID() })).status()).toBe(404);
});
test("exports open as what they say they are, and errors are plain", async ({ request }) => {
  const id = await idOf(request, "Raft Season"), get = (q: string) => request.get(`/api/print/${id}?${q}`);
  for (const [format, start] of [["pdf", "%PDF-"], ["docx", "PK"]] as const) { const r = await get(`what=work&format=${format}`); expect(r.status()).toBe(200); expect((await r.body()).subarray(0, start.length).toString()).toBe(start); expect(r.headers()["content-disposition"]).toContain(`.${format}`); }
  expect((await get("what=work&format=exe")).status()).toBe(400); expect((await request.get(`/api/print/${randomUUID()}?what=page&format=pdf`)).status()).toBe(404);
});
test("a scene is dragged to another chapter on the board", async ({ page, request }) => {
  const root = await idOf(request, "The Warden of Cinderwick"), from = randomUUID(), to = randomUUID(), scene = randomUUID();
  for (const [id, parentId, type, title] of [[from, root, "chapter", "Test from"], [to, root, "chapter", "Test to"], [scene, from, "scene", "Test moving scene"]]) await op(request, root, { op: "part.add", id, parentId, type, title });
  await page.setViewportSize({ width: 1440, height: 900 }); await page.goto(`/e/${root}/work?view=board`);
  const column = (name: string) => page.getByRole("list", { name: "Outline board" }).locator("> li").filter({ has: page.locator(`input[value="${name}"], textarea:text-is("${name}")`) }), card = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Test moving scene", exact: true }) }).last();
  await column("Test to").scrollIntoViewIfNeeded(); await card.dragTo(column("Test to").getByRole("button", { name: "Add a scene" }));
  await expect(async () => expect((await parts(request, root)).find((p) => p.id === scene)?.parentId).toBe(to)).toPass({ timeout: 8000 });
});
