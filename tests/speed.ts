// How fast the built site is with a very large, made-up world. Run the browser tests once first, then:
//   npm run test:speed
// It fills only the browser tests' own database, which every test run empties.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import type { Doc } from "@/lib/doc";
import * as schema from "@/server/db/schema";
import { getTypes, getUniverse, relationByKey } from "@/server/world/universe";
import { graphics } from "./graphics.mjs";

const PAGES = 5000, CHAPTERS = 40, SCENES = 5, OBJECTS = 3000, url = "postgres://demiurge@127.0.0.1:5440/demiurge_e2e", site = "http://localhost:4402";
const pool = new Pool({ connectionString: url }), db = drizzle(pool, { schema, casing: "snake_case" }), { entries, links, mapObjects } = schema;
const words = "ash kiln marsh lantern bell river glass winter hollow ember salt road keeper tide thread copper moth orchard stone veil".split(" "), word = (i: number) => words[(i * 7919) % words.length];
const prose = (n: number, seed: number) => Array.from({ length: n }, (_, i) => word(seed + i * i)).join(" ");
const doc = (n: number, seed: number, to: { id: string; title: string }[] = []): Doc => ({ type: "doc", content: Array.from({ length: Math.ceil(n / 80) }, (_, i) => ({ type: "paragraph", content: [{ type: "text", text: `${prose(Math.min(80, n), seed + i * 31)} ` }, ...(to[i] ? [{ type: "mention", attrs: { id: to[i].id, title: to[i].title, label: null } }] : [])] })) }) as Doc;
const insert = async <T extends object>(table: Parameters<typeof db.insert>[0], rows: T[]) => { for (let i = 0; i < rows.length; i += 500) await db.insert(table).values(rows.slice(i, i + 500) as never); };

async function fill() {
  const [{ id: found } = { id: "" }] = await db.select({ id: entries.id }).from(entries).where(eq(entries.title, "Speed Novel")); if (found) return find();
  const universeId = (await getUniverse(db)).id, types = await getTypes(db, universeId), type = (k: string) => types.find((t) => t.key === k)!, rel = async (k: string) => (await relationByKey(db, universeId, k)).id, [mentions, related, part] = [await rel("mentions"), await rel("related"), await rel("part_of")];
  const kinds = ["character", "world", "moon", "system", "faction", "term", "event", "item", "station", "creature"], pages = Array.from({ length: PAGES }, (_, i) => ({ id: randomUUID(), title: `${word(i)} ${word(i * 3 + 1)} ${i}`, kind: kinds[i % kinds.length] }));
  const make = (id: string, k: string, title: string, body: Doc | null, n: number, more = {}) => ({ id, universeId, typeId: type(k).id, title, summary: prose(14, title.length), body, bodyText: body ? prose(n, 3) : "", words: n, ...more });
  const near = (i: number) => [1, 17, 240].map((d) => pages[(i + d) % PAGES]);
  await insert(entries, pages.map((p, i) => make(p.id, p.kind, p.title, doc(240, i, near(i)), 240, p.kind === "event" ? { times: { from: { year: i } } } : {})));
  const novel = randomUUID(), all: object[] = [make(novel, "piece", "Speed Novel", null, 0, { fields: { [type("piece").fields.find((f) => f.key === "medium")!.id]: "Novel" } })], ties: object[] = [];
  for (let c = 0; c < CHAPTERS; c++) { const chapter = randomUUID(); all.push(make(chapter, "chapter", `Chapter ${c + 1}`, null, 0)); ties.push({ universeId, sourceId: chapter, targetId: novel, relationTypeId: part, origin: "part", position: c });
    for (let s = 0; s < SCENES; s++) { const scene = randomUUID(); all.push(make(scene, "scene", `Scene ${c + 1}.${s + 1}`, doc(600, c * 9 + s), 600)); ties.push({ universeId, sourceId: scene, targetId: chapter, relationTypeId: part, origin: "part", position: s }); } }
  all.push(make(randomUUID(), "term", "Speed Long Text", doc(60_000, 5), 60_000)); await insert(entries, all);
  await insert(links, [...ties, ...pages.flatMap((p, i) => near(i).map((q) => ({ universeId, sourceId: p.id, targetId: q.id, relationTypeId: mentions, origin: "mention" }))), ...pages.map((p, i) => ({ universeId, sourceId: p.id, targetId: pages[(i * 13 + 5) % PAGES].id, relationTypeId: related, origin: "manual" })).filter((l) => l.sourceId !== l.targetId), ...pages.slice(1, 1500).map((p) => ({ universeId, sourceId: p.id, targetId: pages[0].id, relationTypeId: related, origin: "manual" }))]);
  const suns = pages.filter((p) => p.kind === "system").slice(0, 500), rest = pages.filter((p) => ["world", "moon", "station"].includes(p.kind)), ids = suns.map(() => randomUUID()), at = (i: number) => [Math.cos(i * 2.4) * Math.sqrt(i) * 14, ((i * 37) % 60) - 30, Math.sin(i * 2.4) * Math.sqrt(i) * 14];
  await insert(mapObjects, suns.map((p, i) => ({ id: ids[i], universeId, entryId: p.id, shape: "body", at: at(i) }))); const bodies = Array.from({ length: OBJECTS - suns.length }, (_, i) => ({ universeId, entryId: rest[i % rest.length].id, shape: "body", parentId: ids[i % ids.length], orbit: { radius: 2 + (i % 5) * 1.4, tilt: (i * 13) % 40, speed: 0.4, phase: (i % 17) / 17 } }));
  await insert(mapObjects, bodies); await pool.query("analyze"); return find();
}
async function find() { const id = async (t: string) => (await db.select({ id: entries.id }).from(entries).where(eq(entries.title, t)))[0].id; const { rows } = await pool.query<{ id: string }>("select target_id as id from links group by 1 order by count(*) desc limit 1"); return { novel: await id("Speed Novel"), long: await id("Speed Long Text"), hub: rows[0].id }; }
const middle = (n: number[]) => [...n].sort((a, b) => a - b)[Math.floor(n.length / 2)];

async function main() {
const it = await fill(); await pool.end();
if (await fetch(site).then(() => true, () => false)) throw new Error("Something else is using port 4402.");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "localhost", "-p", "4402"], { stdio: "ignore", env: { ...process.env, DATABASE_URL: url, BETTER_AUTH_URL: site, OWNER_EMAIL: "owner@example.com", BETTER_AUTH_SECRET: "only-for-browser-tests-on-this-computer", FILES_DIR: ".local/e2e-files" } });
const browser = await chromium.launch(graphics);
try {
  for (let i = 0; i < 60 && !(await fetch(`${site}/sign-in`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
  const { cookies } = JSON.parse(readFileSync(".local/e2e-state.json", "utf8")) as { cookies: { name: string; value: string }[] }, cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  const paths = { Home: "/", Worlds: "/worlds", Characters: "/characters", Lore: "/lore", Timeline: "/timeline", Coverage: "/coverage", Library: "/library", "Search for “kiln”": "/api/search?q=kiln", Names: "/api/names", Pair: "/api/pair", "Most linked page": `/e/${it.hub}`, "Long text": `/e/${it.long}`, Workspace: `/e/${it.novel}/work`, "Workspace texts": `/api/work/${it.novel}?texts`, Map: "/map", "Whole graph": "/api/graph" };
  console.log("From the server, whole answer, middle of 3 (ms)      normal  presenting     KB");
  for (const [name, path] of Object.entries(paths)) {
    const took: number[][] = [[], []]; let size = 0;
    for (let i = 0; i < 4; i++) for (const on of [0, 1]) { const start = performance.now(), r = await fetch(site + path, { headers: { cookie: `${cookie}${on ? "; demiurge-presenting=1" : ""}` } }), b = await r.arrayBuffer(); if (!r.ok) throw new Error(`${path}: ${r.status}`); if (i) took[on].push(performance.now() - start); if (!on) size = b.byteLength; }
    console.log(name.padEnd(52), String(Math.round(middle(took[0]))).padStart(6), String(Math.round(middle(took[1]))).padStart(11), String(Math.round(size / 1024)).padStart(6));
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: ".local/e2e-state.json" }), page = await context.newPage(); await page.addInitScript("globalThis.__name = (f) => f"); // The script runner adds calls to it
  const until = async (path: string, ready: string) => { const start = Date.now(); await page.goto(site + path); await page.locator(ready).first().waitFor({ timeout: 40_000 }); return Date.now() - start; };
  /** From a key going down to the next frame on screen. */
  const typing = async (where: string) => {
    await page.locator(where).first().click(); await page.waitForTimeout(500);
    await page.evaluate(() => { const w = window as unknown as { took: number[] }; w.took = []; addEventListener("keydown", () => { const s = performance.now(); requestAnimationFrame(() => setTimeout(() => w.took.push(performance.now() - s))); }, true); });
    for (let i = 0; i < 40; i++) { await page.keyboard.press(i % 6 === 5 ? "Space" : "a"); await page.waitForTimeout(40); }
    const took = (await page.evaluate(() => (window as unknown as { took: number[] }).took)).sort((a, b) => a - b); return `${Math.round(took[20])} ms, worst ${Math.round(took.at(-1)!)} ms`;
  };
  console.log("\nIn the browser"); const editor = '[contenteditable="true"]';
  console.log("Home, ready:", await until("/", "main h2"), "ms"); console.log("60,000 words in one text, ready:", await until(`/e/${it.long}`, editor), "ms; a key press:", await typing(editor));
  console.log("120,000 word novel, ready:", await until(`/e/${it.novel}/work`, "main nav, main button"), "ms"); await page.locator(editor).first().waitFor({ timeout: 5000 }).catch(() => {}); if (await page.locator(editor).count()) console.log("  a key press:", await typing(editor));
  console.log(`Map with ${OBJECTS} objects, ready:`, await until("/map", "main canvas"), "ms"); await page.waitForTimeout(2500);
  console.log("  frames a second, moving:", await page.evaluate(() => new Promise<number>((done) => { const c = document.querySelector("main canvas")!, r = c.getBoundingClientRect(), send = (type: string, x: number) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, buttons: 1, clientX: r.x + x, clientY: r.y + 300 })); let n = 0; const start = performance.now(); send("pointerdown", 400); const step = () => { n++; send("pointermove", 400 + n * 2); if (performance.now() - start > 3000) { send("pointerup", 400); done(Math.round(n / 3)); } else requestAnimationFrame(step); }; requestAnimationFrame(step); })));
} finally { await browser.close(); server.kill(); }
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
