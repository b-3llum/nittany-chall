// Renders marketing/one-pager.html to a one-page US Letter PDF (marketing/gapcheck-one-pager.pdf).
// Usage: npx tsx scripts/render-one-pager.mts
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 816, height: 1056 } }); // 8.5x11in at 96dpi
await page.goto(pathToFileURL(resolve("marketing/one-pager.html")).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const overflow = await page.evaluate(() => document.body.scrollHeight - 1056);
if (overflow > 0) console.warn(`warning: content is ${overflow}px taller than one page`);
await page.pdf({ path: "marketing/gapcheck-one-pager.pdf", format: "Letter", printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log("wrote marketing/gapcheck-one-pager.pdf");
