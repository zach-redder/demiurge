import { expect, test, type APIRequestContext } from "@playwright/test";
import { strFromU8, strToU8, unzipSync } from "fflate";
import { png } from "../helpers/png";

const find = async (request: APIRequestContext, q: string) => (await (await request.get("/api/search", { params: { q } })).json()).items[0] as { id: string; title: string; typeId: string };
const text = (t: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: t }] }] });
const NOBODY = "00000000-0000-4000-8000-000000000000";

test("search finds names, other names, text and misspellings", async ({ request }) => {
  for (const q of ["Harrowmere", "kiln moon", "harowmere"]) expect((await find(request, q)).title, q).toBe("Harrowmere");
  const inText = await (await request.get("/api/search", { params: { q: "nervous" } })).json();
  expect(inText.items[0].title).toBe("The Glaziers");
  expect(inText.items[0].excerpt).toContain("⟦nervous⟧");
  expect((await request.get("/api/search?q=%25%27%3B--&type=nonsense")).status()).toBe(200);
});

test("saves go up one version at a time, and a stale one is turned away", async ({ request }) => {
  const { id } = await find(request, "Longlight Lamp"), url = `/api/entries/${id}`, { version } = await (await request.get(`${url}?full`)).json();
  const first = await request.post(url, { data: { version, patch: { body: text("It hums at dusk.") } } });
  expect([first.status(), (await first.json()).version]).toEqual([200, version + 1]);
  const stale = await request.post(url, { data: { version, patch: { body: text("Lost?") } } });
  expect([stale.status(), (await stale.json()).conflict]).toEqual([409, true]);
  expect(JSON.stringify((await (await request.get(`${url}?full`)).json()).body)).toContain("It hums at dusk.");
});

test("bad requests are refused without changing anything", async ({ request }) => {
  const { id } = await find(request, "Banking"), url = `/api/entries/${id}`, before = await (await request.get(`${url}?full`)).json();
  for (const data of [{}, { version: 1, patch: { universeId: NOBODY } }, { version: 1, patch: { body: { type: "paragraph" } } }, { version: -1 }]) expect((await request.post(url, { data })).status(), JSON.stringify(data)).toBe(400);
  expect((await request.post(url, { headers: { "content-type": "application/json" }, data: Buffer.from("{oops") })).status()).toBe(400);
  expect((await request.get(`/api/entries/${NOBODY}`)).status()).toBe(404);
  expect((await request.post(`/api/entries/${NOBODY}`, { data: { version: 1, patch: { title: "x" } } })).status()).toBe(404);
  expect((await request.post(url, { headers: { origin: "https://elsewhere.example" }, data: { version: before.version, patch: { title: "Taken" } } })).status()).toBe(403);
  expect(await (await request.get(`${url}?full`)).json()).toEqual(before);
});

test("a picture can be added and read back, and other files can't", async ({ request }) => {
  const buffer = Buffer.from(png(8, 6)), added = await request.post("/api/files", { multipart: { file: { name: "Lamp sketch.png", mimeType: "image/png", buffer } } });
  expect(added.status()).toBe(201);
  const asset = await added.json(), file = await request.get(`/api/files/${asset.id}`);
  expect([asset.width, asset.height, file.headers()["content-type"], file.headers()["x-content-type-options"]]).toEqual([8, 6, "image/png", "nosniff"]);
  expect(file.headers()["cache-control"]).toContain("private");
  expect((await file.body()).equals(buffer)).toBe(true);
  const part = await request.get(`/api/files/${asset.id}`, { headers: { range: "bytes=0-7" } });
  expect([part.status(), (await part.body()).length]).toEqual([206, 8]);
  const page = await request.post("/api/files", { multipart: { file: { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("<script>alert(1)</script>") } } });
  expect([page.status(), (await page.json()).error.code]).toEqual([400, "BAD_FILE"]);
});

test("the graph has every link's both ends", async ({ request }) => {
  const g = await (await request.get("/api/graph")).json(), ids = new Set(g.nodes.map((n: { id: string }) => n.id));
  expect(g.edges.length).toBeGreaterThan(20);
  expect(g.edges.every((e: { source: string; target: string }) => ids.has(e.source) && ids.has(e.target))).toBe(true);
  const { id } = await find(request, "Harrowmere"), near = await (await request.get("/api/graph", { params: { center: id } })).json();
  expect(near.nodes.length).toBeLessThan(g.nodes.length);
});

test("an import shows first, then makes linked pages", async ({ request }) => {
  const files = { "Test Lantern.md": "---\ntags: [test-import]\n---\nHung in [[Test Tower]].", "Test Tower.md": "Tall." }, typeId = (await find(request, "Banking")).typeId;
  const form = (choices?: object) => { const f = new FormData(); for (const [name, body] of Object.entries(files)) { f.append("file", new File([strToU8(body) as BlobPart], name)); f.append("path", name); } f.append("split", "auto"); if (choices) f.append("choices", JSON.stringify(choices)); return f; };
  const preview = await (await request.post("/api/import", { multipart: form() })).json();
  expect(preview.items.map((i: { title: string }) => i.title).sort()).toEqual(["Test Lantern", "Test Tower"]);
  expect((await (await request.get("/api/search?q=Test+Lantern")).json()).items.some((i: { title: string }) => i.title === "Test Lantern")).toBe(false);
  const done = await (await request.post("/api/import", { multipart: form({ source: "test", typeId, include: Object.fromEntries(preview.items.map((i: { key: string }) => [i.key, null])), files: [], stubs: false }) })).json();
  expect(done.count).toBe(2);
  const tower = await find(request, "Test Tower"), linked = await (await request.get("/api/search", { params: { linksTo: tower.id } })).json();
  expect(linked.items.map((i: { title: string }) => i.title)).toEqual(["Test Lantern"]);
});

test("everything can be exported, and so can one page", async ({ request }) => {
  const all = await request.get("/api/export");
  expect(all.headers()["content-type"]).toContain("zip");
  const zip = unzipSync(new Uint8Array(await all.body())), names = Object.keys(zip), page = names.find((n) => n.endsWith("Harrowmere.md"));
  expect(page).toBeTruthy();
  expect(strFromU8(zip[page!])).toContain("[[Cinderwick]]");
  expect(names.some((n) => n.endsWith("links.json"))).toBe(true);
  expect(names.filter((n) => /session|verification|account/i.test(n))).toEqual([]);
  const one = await request.get(`/api/export/${(await find(request, "Harrowmere")).id}`);
  expect([one.status(), await one.text()]).toEqual([200, expect.stringContaining("A cold chimney is a grave with a door.")]);
});
