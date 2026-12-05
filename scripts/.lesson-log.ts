import { chromium } from "@playwright/test";

import { signedInContext } from "./lib/signed-in";
const [, , path, key, tag, wait = "6000"] = process.argv;
const DEV_URL = "http://localhost:5731";
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
  const context = await signedInContext(browser, DEV_URL, {
    viewport: { width: 900, height: 1000 },
  });
  const page = await context.newPage();
  page.on("console", (m) => {
    if (m.text().startsWith(tag!)) console.log(m.text().slice(0, 300));
  });
  await page.goto(`${DEV_URL}/theory/${path}?preview=1&tier=high&promos=off`, {
    waitUntil: "domcontentloaded",
    timeout: 180000,
  });
  const frame = page.locator(`[data-still-key$="#${key}"]`).first();
  await frame.scrollIntoViewIfNeeded({ timeout: 60000 });
  await page.waitForSelector(`[data-still-key$="#${key}"][data-still-ready]`, {
    timeout: 120000,
  });
  await page.waitForTimeout(Number(wait));
} finally {
  await browser.close();
}
