/**
 * What one cold start of the server costs: a fresh Node imports the built
 * server (`build/server/index.js`) the way a new Netlify function does, and we
 * count the modules it loads and the CPU it spends. On Vercel (the host
 * until 2026-12-13) most of our billed CPU was cold starts (2026-12-08: ~1,900 modules,
 * ~2.1 s CPU each, from dependencies left outside the server build). See
 * `docs/deploying.md`, "Cold starts".
 *
 *   npm run cold-start            prints the numbers
 *   npm run cold-start:budget     fails when over the budget (CI)
 *
 * Plain Node on purpose (no tsx): a loader would add its own start-up cost.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Raise these only with a reason in the commit; every module is CPU on every cold start. */
const BUDGET = { modules: 400, cpuMs: 1200 };
const RUNS = 3;

const args = process.argv.slice(2);

if (args[0] === "--probe") {
  // One measurement, in this fresh process.
  const counts = new Map();
  registerHooks({
    load(url, context, next) {
      const pkg = url.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1];
      const key = pkg ?? (url.startsWith("node:") ? "node:" : "app");
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return next(url, context);
    },
  });
  const cpu0 = process.cpuUsage();
  await import(pathToFileURL(args[1]).href);
  const cpu = process.cpuUsage(cpu0);
  const modules = [...counts.values()].reduce((a, b) => a + b, 0);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8);
  process.stdout.write(
    JSON.stringify({ modules, cpuMs: (cpu.user + cpu.system) / 1000, top }),
  );
  process.exit(0);
}

const budget = args.includes("--budget");
const server = resolve(
  args.find((a) => !a.startsWith("--")) ?? "build/server/index.js",
);
if (!existsSync(server)) {
  console.error(`No server build at ${server}: run \`npm run build\` first.`);
  process.exit(1);
}

// The tests' complete settings (the server refuses to start without them),
// under whatever the shell has; production React, as on Netlify.
const { TEST_ENV } = await import("../test/support/test-env.ts");
const env = { ...TEST_ENV, ...process.env, NODE_ENV: "production" };

const self = fileURLToPath(import.meta.url);
const runs = [];
for (let i = 0; i < RUNS; i++) {
  const out = spawnSync(process.execPath, [self, "--probe", server], {
    encoding: "utf8",
    env,
  });
  if (out.status !== 0) {
    console.error(out.stderr || out.stdout);
    console.error("The server build failed to load.");
    process.exit(1);
  }
  runs.push(JSON.parse(out.stdout));
}
runs.sort((a, b) => a.cpuMs - b.cpuMs);
const median = runs[Math.floor(RUNS / 2)];

console.log(
  `Cold start: ${median.modules} modules, ${Math.round(median.cpuMs)} ms CPU (median of ${RUNS}; budget ${BUDGET.modules} modules, ${BUDGET.cpuMs} ms)`,
);
for (const [name, n] of median.top)
  console.log(`  ${String(n).padStart(5)}  ${name}`);

if (budget) {
  const over = [];
  if (median.modules > BUDGET.modules) over.push("modules");
  if (median.cpuMs > BUDGET.cpuMs) over.push("CPU");
  if (over.length) {
    console.error(
      `Over the cold-start budget (${over.join(" and ")}). Something heavy now loads when the server starts: bundle it (vite.config.ts ssr.noExternal) or load it where it is used.`,
    );
    process.exit(1);
  }
}
