import { chromium } from "playwright-core";
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal"],
});
const page = await browser.newPage();
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(m.type(), m.text().slice(0, 400));
});
page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 400)));
page.on("requestfailed", (r) => console.log("failed", r.url()));
await page.goto("http://localhost:5731/tools/cabin?box=manual", {
  waitUntil: "load",
});
await page.waitForTimeout(15000);
console.log("ready", await page.evaluate(() => window.cabinReady));
await browser.close();
