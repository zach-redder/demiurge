// Screenshots and accessibility for pages of the built site, signed in as the test owner.
//   node tests/review.mjs home worlds sign-in       (run the browser tests once first, to have a session)
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "@playwright/test";

const paths = process.argv.slice(2).map((p) => (p === "home" ? "/" : `/${p}`)), site = "http://localhost:4402", out = ".screens";
mkdirSync(out, { recursive: true });
if (await fetch(site).then(() => true, () => false)) throw new Error("Something else is using port 4402.");
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "localhost", "-p", "4402"], {
  stdio: "ignore",
  env: {
    ...process.env, DATABASE_URL: "postgres://demiurge@127.0.0.1:5440/demiurge_e2e", BETTER_AUTH_URL: site,
    OWNER_EMAIL: "owner@example.com", BETTER_AUTH_SECRET: "only-for-browser-tests-on-this-computer",
  },
});
const browser = await chromium.launch();
try {
  for (let i = 0; i < 60 && !(await fetch(`${site}/sign-in`).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
  for (const path of paths) {
    await Promise.all([375, 768, 1440].map(async (width) => {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce", storageState: path === "/sign-in" ? undefined : ".local/e2e-state.json" });
      const page = await context.newPage(), problems = [];
      page.on("console", (m) => m.type() === "error" && problems.push(m.text().slice(0, 300)));
      page.on("pageerror", (e) => problems.push(String(e)));
      await page.goto(site + path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const name = path === "/" ? "home" : path.slice(1).replace(/\W+/g, "-");
      await page.screenshot({ path: `${out}/${name}-${width}.png`, fullPage: true });
      const { violations } = await new AxeBuilder({ page }).analyze();
      console.log(path, width, page.url() === site + path ? "" : `went to ${page.url()}`, JSON.stringify({ overflow, problems, axe: violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)}`) }));
      await context.close();
    }));
  }
} finally {
  await browser.close();
  server.kill(); // Only ever the server started above
}
