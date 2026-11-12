// Renders the two flyers in a recruiting-kit HTML file to print-ready US Letter PDFs in marketing/.
// Usage: npx tsx scripts/render-flyers.mts <path-to-recruiting-kit.html>
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const src = process.argv[2];
if (!src) throw new Error("pass the kit HTML path");
await mkdir("marketing", { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 816, height: 1056 } }); // 8.5x11in at 96dpi, so the PNG matches the PDF
await page.goto(pathToFileURL(src).href, { waitUntil: "networkidle" });
await page.waitForSelector(".qr img[src^='data:']", { state: "attached" });

for (const [cls, name] of [["stu", "flyer-students"], ["men", "flyer-mentors"]] as const) {
  // Show only this sheet, at exact paper size, then print it.
  await page.evaluate((c) => {
    document.documentElement.dataset.theme = "light";
    document.body.style.background = "#fff";
    document.querySelectorAll<HTMLElement>(".wrap > *").forEach((el) => (el.style.display = el.querySelector(`.sheet.${c}`) ? "" : "none"));
    document.querySelectorAll<HTMLElement>(".group > *").forEach((el) => (el.style.display = el.classList.contains("flyers") ? "" : "none"));
    const wrap = document.querySelector<HTMLElement>(".wrap")!;
    wrap.style.cssText = "padding:0;margin:0;max-width:none";
    const group = document.querySelector<HTMLElement>(`.group:has(.sheet.${c})`)!;
    group.style.cssText = "padding:0;border:0;border-radius:0;background:#fff";
    const flyers = document.querySelector<HTMLElement>(".flyers")!;
    flyers.style.cssText = "display:block";
    flyers.querySelectorAll<HTMLElement>(".sheet").forEach((s) => {
      s.style.display = s.classList.contains(c) ? "flex" : "none";
      s.style.width = "8.5in";
      s.style.height = "11in";
      s.style.borderRadius = "0";
      s.style.boxShadow = "none";
    });
  }, cls);
  await page.pdf({ path: `marketing/${name}.pdf`, width: "8.5in", height: "11in", printBackground: true, margin: { top: "0", right: "0", bottom: "0", left: "0" }, pageRanges: "1" });
  await page.screenshot({ path: `marketing/${name}.png`, clip: (await page.locator(`.sheet.${cls}`).boundingBox())! });
  console.log(`marketing/${name}.pdf`);
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".qr img[src^='data:']", { state: "attached" });
}
await browser.close();
