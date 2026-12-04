/**
 * `npm run scenes:collide [name...]`: plays every street scene, every run
 * of it (the story, the prediction's lead-in, the tap clip and each
 * outcome), on `/tools/world` in a real browser, and lists every moment the
 * development check (`world3d/overlap-watch.ts`) saw a vehicle drawn into
 * another or into something fixed (a pole, a sign, a building, a tree), or
 * jump. With the dev server running (`DEV_URL`, default
 * http://localhost:5730). Exits 1 if it found any.
 *
 *   SCENE_SPEED=3   how much faster than life to play (default 3)
 *   PAGES=3         scenes played at once
 */
import { chromium, type Page } from "@playwright/test";

import { STREET_SCENES } from "../app/lib/lesson/street/scenes";
import type { StreetScene } from "../app/lib/lesson/street/street";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const SPEED = Number(process.env.SCENE_SPEED ?? 3);
const PAGES = Number(process.env.PAGES ?? 3);

type Fault =
  | { type: "overlap"; a: string; b: string; depth: number; t: number }
  | { type: "jump"; a: string; metres: number; t: number };

const wanted = process.argv.slice(2);
const scenes = Object.entries(STREET_SCENES as Record<string, StreetScene>)
  .filter(([name]) => !wanted.length || wanted.includes(name))
  .flatMap(([name, scene]) => {
    const runs = ["story"];
    if (scene.freeze !== undefined) runs.push("led");
    if (scene.hazard) runs.push("tap");
    for (const outcome of Object.keys(scene.outcomes ?? {})) runs.push(outcome);
    // A run's length: its own, plus the lead-in a tap clip adds.
    const secondsOf = (run: string) =>
      (scene.outcomes?.[run]?.seconds ?? scene.seconds) +
      (run === "tap" ? 6 : 0);
    return runs.map((run) => ({ name, run, seconds: secondsOf(run) }));
  });

const found: string[] = [];

async function play(page: Page, job: (typeof scenes)[number]) {
  await page.goto(
    `${DEV_URL}/tools/world?scene=${job.name}&run=${job.run}&shot=1&tier=high&promos=off`,
    { waitUntil: "domcontentloaded", timeout: 120_000 },
  );
  await page.waitForFunction(
    () => (window as { worldReady?: boolean }).worldReady === true,
    undefined,
    { timeout: 120_000 },
  );
  await page.waitForTimeout((job.seconds / SPEED) * 1000 + 1500);
  const faults = await page.evaluate(
    () => (window as { __sceneFaults?: Fault[] }).__sceneFaults ?? [],
  );
  const worst = new Map<string, number>();
  for (const f of faults) {
    const key = f.type === "overlap" ? `${f.a} into ${f.b}` : `${f.a} jumps`;
    worst.set(
      key,
      Math.max(worst.get(key) ?? 0, f.type === "overlap" ? f.depth : f.metres),
    );
  }
  for (const [what, size] of worst) {
    found.push(`${job.name} (${job.run}): ${what}, ${size.toFixed(2)} m`);
  }
  console.log(
    `${worst.size ? "✗" : "✓"} ${job.name} (${job.run})${worst.size ? `: ${[...worst.keys()].join("; ")}` : ""}`,
  );
}

const browser = await chromium.launch({
  args:
    process.env.SCENE_GL === "swiftshader"
      ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
      : ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
try {
  const queue = [...scenes];
  await Promise.all(
    Array.from({ length: PAGES }, async () => {
      const context = await browser.newContext({
        viewport: { width: 900, height: 560 },
      });
      await context.addInitScript((speed) => {
        (window as { __sceneSpeed?: number }).__sceneSpeed = speed;
      }, SPEED);
      const page = await context.newPage();
      for (let job = queue.shift(); job; job = queue.shift()) {
        try {
          await play(page, job);
        } catch (error) {
          found.push(
            `${job.name} (${job.run}): did not play (${String(error).split("\n")[0]})`,
          );
          console.log(`? ${job.name} (${job.run}): did not play`);
        }
      }
      await context.close();
    }),
  );
} finally {
  await browser.close();
}

console.log(`\n${scenes.length} runs, ${found.length} faults`);
for (const line of found.sort()) console.log(`  ${line}`);
process.exit(found.length ? 1 : 0);
