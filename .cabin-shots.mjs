import { chromium } from "playwright-core";
const [, , out, ...specs] = process.argv;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
for (const spec of specs) {
  const [name, query] =
    spec.split("=", 2).length === 2
      ? [spec.slice(0, spec.indexOf("=")), spec.slice(spec.indexOf("=") + 1)]
      : [spec, ""];
  await page.goto(`http://localhost:5731/tools/cabin?${query}`, {
    waitUntil: "load",
  });
  await page.waitForFunction(() => window.cabinReady === true, null, {
    timeout: 60000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("shot", name);
}
await browser.close();
