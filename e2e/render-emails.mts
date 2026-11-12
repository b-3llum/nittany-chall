// Dev helper: screenshots the latest test emails so the template can be reviewed. Run: npx tsx e2e/render-emails.mts
import { readdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "@playwright/test";

const dir = ".mailbox";
const files = (await readdir(dir)).filter((f) => f.endsWith(".html")).sort();
const pick = new Map<string, string>();
for (const f of files) {
  const kind = /confirm|approved|chat|accepted|week|plan/i.exec(await (await import("node:fs/promises")).readFile(path.join(dir, f), "utf8")) ? f : f;
  pick.set(f, kind);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640, height: 900 } });
const out: string[] = [];
for (const f of files.slice(0, 8)) {
  await page.goto("file://" + path.resolve(dir, f));
  const png = path.resolve(dir, f.replace(/\.html$/, ".png"));
  await page.screenshot({ path: png, fullPage: true });
  out.push(png);
}
await browser.close();
console.log(out.join("\n"));
