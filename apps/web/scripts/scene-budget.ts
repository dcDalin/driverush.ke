/**
 * `npm run scenes:budget`: what each 3D canvas costs on a normal phone. It
 * opens every street scene (`/tools/world`) and the board on the low tier
 * with the CPU slowed six times, as a cheap Android is, and reads the
 * canvas's draw calls, triangles, textures and geometries and its frames per
 * second (`app/lib/three/dev-probe.tsx`, development only). With the dev
 * server running (`DEV_URL`, default http://localhost:5730).
 *
 *   npm run scenes:budget -- --record   writes the numbers as the budget
 *                                        (`scripts/scene-budget.json`)
 *   npm run scenes:budget [name...]      checks against it; exits 1 when a
 *                                        canvas draws more than its budget
 *                                        (plus 10%) or runs under 30 fps
 *   npm run scenes:budget -- --high      the same for the full picture a
 *                                        strong device gets: the high tier,
 *                                        a laptop-sized screen at 2x, the
 *                                        CPU at full speed, at least 50 fps
 *                                        (`scripts/scene-budget-high.json`)
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { type Browser, chromium, type Page } from "@playwright/test";

import { STREET_SCENES } from "../app/lib/lesson/street/scenes";
import type { CanvasCost } from "../app/lib/three/dev-probe";

const DEV_URL = process.env.DEV_URL ?? "http://localhost:5730";
const HIGH = process.argv.includes("--high");
const TIER = HIGH ? "high" : "low";
const BUDGET_FILE = join(
  import.meta.dirname,
  HIGH ? "scene-budget-high.json" : "scene-budget.json",
);
const RECORD = process.argv.includes("--record");
const wanted = process.argv.slice(2).filter((a) => !a.startsWith("--"));
/**
 * Frames a second a canvas must hold: the low tier on a slowed CPU, the
 * high tier (what a strong device starts on) at full speed.
 */
const MIN_FPS = HIGH ? 50 : 30;
/** Room over the recorded numbers before a canvas is over budget. */
const SLACK = 1.1;

type Job = { name: string; url: string; canvas: string; board?: boolean };

const jobs: Job[] = [
  ...Object.keys(STREET_SCENES).map((name) => ({
    name,
    url: `/tools/world?scene=${name}&run=story&tier=${TIER}&promos=off`,
    canvas: "scene",
  })),
  {
    name: "board",
    url: "/model-town-board/play?sponsor=heltz",
    canvas: "board",
    board: true,
  },
].filter((job) => !wanted.length || wanted.includes(job.name));

async function measure(browser: Browser, job: Job): Promise<CanvasCost> {
  const context = await browser.newContext({
    viewport: HIGH ? { width: 1440, height: 900 } : { width: 412, height: 860 },
    deviceScaleFactor: 2,
  });
  if (job.board) {
    // The low tier and one car, so runs compare. The visit is marked as
    // started first: a new tab's first page would otherwise wipe these as a
    // new guest visit (`app/lib/progress/guest-visit.ts`), and the board
    // would run on the tier this Mac gets (high, with shadows).
    await context.addInitScript((quality) => {
      sessionStorage.setItem("driverush:visit", "1");
      localStorage.setItem(
        "driverush:board",
        JSON.stringify({
          state: {
            settings: {
              sound: false,
              quality,
              coached: true,
              car: "saloon",
            },
          },
          version: 1,
        }),
      );
    }, TIER);
  }
  const page: Page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: HIGH ? 1 : 6 });
  try {
    await page.goto(`${DEV_URL}${job.url}`, {
      waitUntil: "domcontentloaded",
      timeout: 180_000,
    });
    await page.waitForFunction(
      (name) =>
        Boolean(
          (window as { __canvasCost?: Record<string, unknown> }).__canvasCost?.[
            name
          ],
        ),
      job.canvas,
      { timeout: 180_000 },
    );
    // Settle, then keep the canvas drawing for a few seconds to count frames.
    // The board only draws while something moves: drive it (the up arrow).
    await page.waitForTimeout(job.board ? 3000 : 6000);
    if (job.board) {
      await page.keyboard.down("ArrowUp");
      await page.waitForTimeout(4000);
    }
    return await page.evaluate(
      (name) =>
        (window as unknown as { __canvasCost: Record<string, CanvasCost> })
          .__canvasCost[name]!,
      job.canvas,
    );
  } catch (error) {
    const shot = join(
      import.meta.dirname,
      `../test-results/budget-${job.name}.png`,
    );
    await page.screenshot({ path: shot }).catch(() => {});
    throw new Error(`${job.name}: ${String(error)} (screenshot ${shot})`);
  } finally {
    await context.close();
  }
}

// No budget recorded yet (the first `--high` run): frames are still checked.
const budget: Record<string, CanvasCost> =
  RECORD || !existsSync(BUDGET_FILE)
    ? {}
    : (JSON.parse(readFileSync(BUDGET_FILE, "utf8")) as Record<
        string,
        CanvasCost
      >);

const browser = await chromium.launch({
  args: ["--use-angle=metal", "--ignore-gpu-blocklist", "--enable-gpu"],
});
const over: string[] = [];
const results: Record<string, CanvasCost> = {};
try {
  for (const job of jobs) {
    let cost: CanvasCost;
    try {
      cost = await measure(browser, job);
    } catch (error) {
      over.push(String(error));
      console.log(`✗ ${String(error)}`);
      continue;
    }
    results[job.name] = cost;
    const limit = budget[job.name];
    const faults: string[] = [];
    if (cost.fps < MIN_FPS) faults.push(`${cost.fps} fps`);
    if (limit) {
      for (const key of [
        "calls",
        "triangles",
        "textures",
        "geometries",
      ] as const) {
        if (cost[key] > Math.ceil(limit[key] * SLACK))
          faults.push(`${key} ${cost[key]} > ${limit[key]}`);
      }
    }
    if (faults.length) over.push(`${job.name}: ${faults.join(", ")}`);
    console.log(
      `${faults.length ? "✗" : "✓"} ${job.name}: ${cost.calls} calls, ${cost.triangles} tris, ${cost.textures} tex, ${cost.geometries} geo, ${cost.fps} fps`,
    );
  }
} finally {
  await browser.close();
}

if (RECORD) {
  if (over.length) console.log(`\nNot recorded:\n${over.join("\n")}`);
  writeFileSync(BUDGET_FILE, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`Recorded ${BUDGET_FILE}`);
} else if (over.length) {
  console.log(`\nOver budget:\n${over.join("\n")}`);
  process.exit(1);
}
