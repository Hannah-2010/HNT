// Usage: pnpm shot [url]  — needs the app running (pnpm dev / pnpm start).
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const url = process.argv[2] ?? "http://localhost:3000";
mkdirSync("docs/screenshots", { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(url, { waitUntil: "networkidle" });
await page.screenshot({ path: "docs/screenshots/viewport.png" });

// Scroll through the page so every scroll-reveal animation fires.
const height = await page.evaluate(() => (document.getElementById("app-scroll") ?? document.body).scrollHeight);
for (let y = 0; y < height; y += 500) {
  await page.evaluate((top) => (document.getElementById("app-scroll") ?? window).scrollTo(0, top), y);
  await page.waitForTimeout(150);
}
await page.waitForTimeout(900);
await page.evaluate(() => (document.getElementById("app-scroll") ?? window).scrollTo(0, 0));
await page.waitForTimeout(300);
await page.screenshot({ path: "docs/screenshots/full.png", fullPage: true });

await browser.close();
console.log("Saved docs/screenshots/viewport.png and full.png");
