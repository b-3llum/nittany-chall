// Renders .github/banner.html to .github/banner.png (2x): npx tsx scripts/render-banner.mts
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import path from "node:path";

const html = path.resolve(".github/banner.html");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(html).href);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.resolve(".github/banner.png") });
await browser.close();
console.log("wrote .github/banner.png");
