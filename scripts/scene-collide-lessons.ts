/**
 * `npm run scenes:collide:lessons [chapter/lesson...]`: the other half of
 * `scenes:collide`: opens every theory lesson that has a 3D scene block
 * other than a street scene (junctions, crossings, overtaking, lights,
 * labs, hotspots…) as a preview, brings each scene into view, lets it play
 * (and loop) and lists what the development check
 * (`world3d/overlap-watch.ts`) saw: a vehicle drawn into another or into
 * something fixed, or a jump. With the dev server running (`DEV_URL`,
 * default http://localhost:5730, `VITE_THEORY=on`). Exits 1 if it found any.
 *
 *   SCENE_SPEED=2   how much faster than life to play
 *   WATCH=20        seconds each scene is watched (at that speed)
 *   SHOTS=dir       also photograph each scene every few seconds there
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { chromium } from "@playwright/test";

import { THEORY_COURSE } from "../app/content/theory/course";
import { signedInContext } from "./lib/signed-in";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const SPEED = Number(process.env.SCENE_SPEED ?? 2);
const WATCH = Number(process.env.WATCH ?? 20);
const SHOTS = process.env.SHOTS;
const root = join(import.meta.dirname, "..");
const TAGS =
  /<(JunctionScene|CrossingScene|OvertakeScene|KeepLeft|DeadLights|TrafficLights|StoppingDistanceLab|FollowingGapLab|TriangleLab|MirrorView|HeadlightReach|Hotspot|WorkedExample[^>]*scene)\b/;

type Fault =
  | { type: "overlap"; scene: string; a: string; b: string; depth: number }
  | {
      type: "jump";
      scene: string;
      a: string;
      metres: number;
      from: [number, number];
      to: [number, number];
    };

const wanted = process.argv.slice(2);
const pages = THEORY_COURSE.chapters.flatMap((chapter) =>
  chapter.lessons
    .filter((lesson) =>
      TAGS.test(
        readFileSync(join(root, "app/content/theory", lesson.file), "utf8"),
      ),
    )
    .map((lesson) => `${chapter.id}/${lesson.id}`)
    .filter((path) => !wanted.length || wanted.includes(path)),
);

const found: string[] = [];
const browser = await chromium.launch({
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
  // Lessons are behind the sign-in wall.
  const context = await signedInContext(browser, DEV_URL, {
    viewport: { width: 900, height: 1000 },
  });
  await context.addInitScript((speed) => {
    (window as { __sceneSpeed?: number }).__sceneSpeed = speed;
  }, SPEED);
  const page = await context.newPage();
  for (const path of pages) {
    await page.goto(
      `${DEV_URL}/theory/${path}?preview=1&tier=high&promos=off`,
      { waitUntil: "domcontentloaded", timeout: 120_000 },
    );
    await page.waitForSelector("[data-still-key]", { timeout: 120_000 });
    const keys = await page.$$eval("[data-still-key]", (els) =>
      els.map((el) => el.getAttribute("data-still-key") ?? ""),
    );
    for (const key of keys) {
      const frame = page.locator(`[data-still-key="${key}"]`).first();
      try {
        await frame.scrollIntoViewIfNeeded({ timeout: 30_000 });
        await page.waitForSelector(
          `[data-still-key="${key}"][data-still-ready]`,
          { timeout: 120_000 },
        );
      } catch {
        found.push(`${key}: did not come up`);
        continue;
      }
      let faults: Fault[];
      try {
        await page.evaluate(() => {
          (window as { __sceneFaults?: unknown[] }).__sceneFaults = [];
        });
        const steps = SHOTS ? 5 : 1;
        for (let i = 0; i < steps; i += 1) {
          await page.waitForTimeout((WATCH * 1000) / steps);
          if (SHOTS) {
            mkdirSync(SHOTS, { recursive: true });
            await frame.screenshot({
              path: join(SHOTS, `${key.replace(/[^a-z0-9]+/gi, "_")}-${i}.png`),
            });
          }
        }
        faults = await page.evaluate(
          () => (window as { __sceneFaults?: Fault[] }).__sceneFaults ?? [],
        );
      } catch (error) {
        found.push(`${key}: lost (${String(error).split("\n")[0]})`);
        continue;
      }
      const worst = new Map<string, number>();
      for (const f of faults.filter((one) => one.scene === key)) {
        const what =
          f.type === "overlap"
            ? `${f.a} into ${f.b}`
            : `${f.a} jumps (${f.from.map((v) => v.toFixed(0)).join(",")} to ${f.to.map((v) => v.toFixed(0)).join(",")})`;
        const size = f.type === "overlap" ? f.depth : f.metres;
        worst.set(what, Math.max(worst.get(what) ?? 0, size));
      }
      for (const [what, size] of worst) {
        found.push(`${key}: ${what}, ${size.toFixed(2)} m`);
      }
      console.log(
        `${worst.size ? "✗" : "✓"} ${key}${worst.size ? `: ${[...worst.keys()].join("; ")}` : ""}`,
      );
    }
  }
} finally {
  await browser.close();
}
console.log(`\n${pages.length} lessons, ${found.length} faults`);
for (const line of found.sort()) console.log(`  ${line}`);
process.exit(found.length ? 1 : 0);
