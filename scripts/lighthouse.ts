/**
 * `npm run lighthouse`: Lighthouse on a phone (its default: a mid-range
 * Android on a slow 4G line) for the public pages that matter most, against
 * a built server, and fails below the targets (owner, 2026-12-10: high
 * Lighthouse scores).
 *
 *   npm run build && npm start        (or the `built` launch config, 5740)
 *   npm run lighthouse                (BASE_URL=http://localhost:5740)
 *   npm run lighthouse -- /help /     (only these pages)
 *   BASE_URL=https://driverush.ke npm run lighthouse
 *
 * Not in the pre-push run: a page takes about half a minute. A local build
 * has no CDN, so its timings are a guide; driverush.ke is the judge.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:5740";

/** Performance targets; accessibility, best practices and SEO are 100. */
const PAGES: Record<string, number> = {
  "/": 80,
  "/model-town-board": 90,
  "/road-signs": 90,
  "/help": 90,
  // The page we send driving schools; its 3D board loads only near the screen.
  "/schools": 90,
  "/sign-in": 90,
};
const OTHERS = 100;
/** Kept out of search on purpose (robots.txt, noindex): no SEO score. */
const UNLISTED = new Set(["/sign-in"]);

type Lhr = {
  categories: Record<string, { score: number | null }>;
  audits: Record<string, { numericValue?: number; displayValue?: string }>;
};

function run(page: string, dir: string): Lhr {
  const out = path.join(dir, `${page.replace(/\W+/g, "_") || "home"}.json`);
  const result = spawnSync(
    "npx",
    [
      "lighthouse",
      new URL(page, BASE).href,
      "--quiet",
      "--output=json",
      `--output-path=${out}`,
      "--chrome-flags=--headless=new",
      "--only-categories=performance,accessibility,best-practices,seo",
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  if (result.status !== 0) throw new Error(`Lighthouse failed on ${page}`);
  return JSON.parse(readFileSync(out, "utf8")) as Lhr;
}

const score = (lhr: Lhr, id: string) =>
  Math.round((lhr.categories[id]?.score ?? 0) * 100);

const asked = process.argv.slice(2);
const pages = asked.length ? asked : Object.keys(PAGES);
const dir = mkdtempSync(path.join(tmpdir(), "lighthouse-"));
const misses: string[] = [];
const rows: Record<string, string | number>[] = [];
try {
  for (const page of pages) {
    const lhr = run(page, dir);
    const perf = score(lhr, "performance");
    const others = {
      a11y: score(lhr, "accessibility"),
      bp: score(lhr, "best-practices"),
      seo: score(lhr, "seo"),
    };
    rows.push({
      page,
      perf,
      ...others,
      fcp: lhr.audits["first-contentful-paint"]?.displayValue ?? "",
      lcp: lhr.audits["largest-contentful-paint"]?.displayValue ?? "",
      tbt: lhr.audits["total-blocking-time"]?.displayValue ?? "",
      cls: lhr.audits["cumulative-layout-shift"]?.displayValue ?? "",
    });
    const target = PAGES[page] ?? 90;
    if (perf < target) misses.push(`${page}: performance ${perf} < ${target}`);
    for (const [name, value] of Object.entries(others)) {
      if (name === "seo" && UNLISTED.has(page)) continue;
      if (value < OTHERS) misses.push(`${page}: ${name} ${value} < ${OTHERS}`);
    }
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.table(rows);
if (misses.length) {
  console.error(`\nBelow target:\n  ${misses.join("\n  ")}`);
  process.exit(1);
}
console.log("\nEvery page on target.");
