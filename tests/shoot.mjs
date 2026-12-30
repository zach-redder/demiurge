// Takes the review screenshots: node tests/shoot.mjs <url> <output folder> [name]
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const [url, out, name = "page"] = process.argv.slice(2);
const browser = await chromium.launch();
await Promise.all(
  [375, 768, 1440].map(async (width) => {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const problems = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text().slice(0, 400)));
    page.on("pageerror", (e) => problems.push(String(e)));
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0, i = 0; y < height; y += 1800, i++) {
      await page.screenshot({ path: `${out}/${name}-${width}-${i}.png`, fullPage: true, clip: { x: 0, y, width, height: Math.min(1800, height - y) } });
    }
    const { violations } = await new AxeBuilder({ page }).analyze();
    console.log(width, { height, overflow, problems, axe: violations.map((v) => `${v.id} x${v.nodes.length}: ${v.nodes[0].html.slice(0, 160)}`) });
  }),
);
await browser.close();
