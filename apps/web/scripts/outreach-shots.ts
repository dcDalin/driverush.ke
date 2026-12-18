/**
 * `npm run outreach:shots`: a picture of each school's own car on the real
 * 3D Model Town Board, for a cold email to that school (owner, 2026-12-14:
 * no lazy outreach; a small school that sees its car on the board pays
 * attention).
 *
 * A school is a brand file in `marketing/outreach/brands/<id>.json` (git
 * ignores `marketing/`: the leads never go in the public repo), the shape
 * `scripts/build-sponsor-art.mjs` reads for a style:
 *
 *   { "name": "…", "style": "sweep" | "split" | "heritage", "roofBoard": true,
 *     "wordmark": { "text": "…", "font": "Anton-Regular.ttf" },
 *     "tagline": { "text": "…", "font": "Poppins-Medium.ttf" },
 *     "colors": { "base": "#…", "primary": "#…", "accent": "#…", "ink": "#…" } }
 *
 * With the dev server running (`DEV_URL`, default http://localhost:5730)
 * it paints each school's saloon and roof board into a scratch folder,
 * opens `/tools/livery-still` in Playwright's Chromium, serves the paint
 * to the page itself (nothing goes in `public/`), waits for the camera to
 * settle and writes `marketing/outreach/shots/<id>.png` (owner, 2026-12-15:
 * a PNG, attached to the email).
 *
 * `npm run outreach:shots -- <id> <id>` shoots only those.
 */
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { chromium } from "@playwright/test";

const root = process.cwd();
const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const brands = join(root, "marketing/outreach/brands");
const out = join(root, "marketing/outreach/shots");
/** Keep in step with WIDTH and HEIGHT in `app/routes/tools/livery-still.tsx`. */
const SIZE = { width: 1080, height: 1080 };

type Brand = {
  name?: string;
  wordmark: { text: string };
  colors: { base: string; primary: string; accent?: string; ink?: string };
};

async function main() {
  const only = process.argv.slice(2);
  const ids = (
    only.length
      ? only
      : readdirSync(brands)
          .filter((f) => f.endsWith(".json"))
          .map((f) => f.replace(/\.json$/, ""))
  ).sort();
  if (!ids.length) throw new Error(`No brand files in ${brands}`);
  mkdirSync(out, { recursive: true });

  const paint = mkdtempSync(join(tmpdir(), "outreach-"));
  try {
    execFileSync(
      "node",
      [
        "scripts/build-sponsor-art.mjs",
        ...ids,
        "--brands",
        brands,
        "--out",
        paint,
        "--cars",
        "saloon",
      ],
      { stdio: "inherit" },
    );

    const browser = await chromium.launch({
      // The real GPU (on a Mac, Metal; elsewhere set SCENE_GL=swiftshader).
      args:
        process.env.SCENE_GL === "swiftshader"
          ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
          : ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
    });
    try {
      const page = await browser.newPage({ viewport: SIZE });
      // The paint, served to the page straight from the scratch folder.
      await page.route("**/__outreach/**", (route) => {
        const file = join(
          paint,
          new URL(route.request().url()).pathname.replace("/__outreach/", ""),
        );
        if (!existsSync(file)) return route.fulfill({ status: 404 });
        return route.fulfill({
          body: readFileSync(file),
          contentType: "image/webp",
        });
      });

      for (const id of ids) {
        const brand = JSON.parse(
          readFileSync(join(brands, `${id}.json`), "utf8"),
        ) as Brand;
        const c = brand.colors;
        const q = new URLSearchParams({
          // The camera: the page's own (`HERO`) unless VIEW says otherwise,
          // e.g. VIEW="angle=30&dist=6".
          ...Object.fromEntries(new URLSearchParams(process.env.VIEW ?? "")),
          name: brand.name ?? brand.wordmark.text,
          base: c.base,
          paint: c.primary,
          ink: c.ink ?? c.primary,
          edge: c.accent ?? c.primary,
          wrap: `/__outreach/${id}/saloon-wrap4-hi.webp`,
          // No ads on the board in a school's picture: the local demo's
          // promotion (an advertiser on the wall) is not theirs to see.
          promos: "off",
        });
        if (existsSync(join(paint, id, "topboard.webp"))) {
          q.set("top", `/__outreach/${id}/topboard.webp`);
        }
        if (existsSync(join(paint, id, "banner-hi.webp"))) {
          q.set("banner", `/__outreach/${id}/banner-hi.webp`);
          q.set("poster", `/__outreach/${id}/poster-logo.webp`);
        }
        // A fresh page each time: the board holds one school at a time.
        await page.goto("about:blank");
        await page.goto(`${DEV_URL}/tools/livery-still?${q}`, {
          waitUntil: "domcontentloaded",
          timeout: 120_000,
        });
        await page.waitForFunction(
          () =>
            (window as Window & { boardReady?: boolean }).boardReady === true,
          undefined,
          { timeout: 180_000 },
        );
        const png = await page.screenshot({ type: "png" });
        writeFileSync(join(out, `${id}.png`), png);
        console.log(`${id}: ${(png.length / 1024).toFixed(0)} KB`);
      }
    } finally {
      await browser.close();
    }
  } finally {
    rmSync(paint, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
