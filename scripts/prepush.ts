/**
 * The checks before anything reaches GitHub (`.husky/pre-push`, owner
 * 2026-12-08): there is no CI. A push to main goes live at once (Netlify
 * builds it, Supabase's GitHub integration applies its migrations), so it
 * is tested here first:
 *
 *   1. the migrations are append-only: a migration main already has ran on
 *      the live project, and Supabase never runs one twice, so an edit to
 *      it would reach nobody (a schema change is a new migration:
 *      `npm run db:diff -- <name>`);
 *   2. `npm run check` (types, lint, format, docs, unit tests);
 *   3. on the local stack (`npm run db:start`): the migrations build exactly
 *      supabase/schemas (`db:diff:check`; the live project only ever sees
 *      migrations), the database suites, the security suite
 *      (`test:security`: who may read, write and pay what), and the smoke
 *      journeys (`e2e:smoke`, the end-to-end tests tagged @smoke).
 *
 * The journeys never reuse `npm run dev` (development, not test): with 5730
 * taken they move to a free port. The checks take minutes, and git holds
 * its connection to GitHub open meanwhile: `scripts/git-setup.mjs` (run by
 * `npm install`) keeps an SSH remote's connection alive.
 *
 * A push of docs only (every file it changes under `docs/` or a `.md`;
 * `scripts/push-scope.ts`) runs only the docs' checks: `docs:check` and
 * Prettier on those files. Every journey: `npm run e2e:all`.
 */
import { spawnSync } from "node:child_process";
import { connect } from "node:net";

import { isDocsOnly } from "./push-scope";

function run(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  return result.status ?? 1;
}

function git(args: string[]) {
  const result = spawnSync("git", args, { encoding: "utf8" });
  return { ok: result.status === 0, out: result.stdout.trim() };
}

function up(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host });
    socket.setTimeout(1000);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(false));
  });
}

function step(title: string, ok: boolean, help = "") {
  if (ok) return;
  console.error(`\npre-push: ${title} failed. Nothing was pushed.${help}`);
  process.exit(1);
}

// 1. Migrations main already has are never edited.
if (git(["rev-parse", "--verify", "--quiet", "origin/main"]).ok) {
  const changed = git([
    "diff",
    "--name-status",
    "origin/main",
    "HEAD",
    "--",
    "supabase/migrations",
  ])
    .out.split("\n")
    .filter((line) => line && !line.startsWith("A"));
  step(
    "Migrations are append-only",
    changed.length === 0,
    `\n${changed.join("\n")}\nThese ran on the live project already. Put the change in a new migration: npm run db:diff -- <name>.`,
  );
}

// 2. A push of docs only runs the docs' checks and stops.
function changedFiles(filter?: string): string[] {
  if (!git(["rev-parse", "--verify", "--quiet", "origin/main"]).ok) return [];
  const args = ["diff", "--name-only", "origin/main", "HEAD"];
  if (filter) args.push(`--diff-filter=${filter}`);
  return git(args).out.split("\n").filter(Boolean);
}
if (isDocsOnly(changedFiles())) {
  console.log("\npre-push: docs only. The docs' checks, not the suites.\n");
  step("docs:check", run("npm", ["run", "docs:check"]) === 0);
  // Deleted files have nothing to format.
  const present = changedFiles("d");
  step(
    "Prettier",
    present.length === 0 ||
      run("npx", ["prettier", "--check", ...present]) === 0,
    "\nnpm run format, then commit.",
  );
  console.log("\npre-push: docs only, all green.\n");
  process.exit(0);
}

console.log("\npre-push 1/5  npm run check\n");
step("npm run check", run("npm", ["run", "check"]) === 0);

step(
  "The local stack",
  await up(54721),
  "\nStart it (npm run db:start) and push again.",
);

console.log("\npre-push 2/5  The migrations build exactly supabase/schemas\n");
step("db:diff:check", run("npm", ["run", "db:diff:check"]) === 0);

console.log("\npre-push 3/5  The database suites\n");
step("test:db", run("npm", ["run", "test:db"]) === 0);

console.log("\npre-push 4/5  The security suite\n");
step("test:security", run("npm", ["run", "test:security"]) === 0);

// The journeys start their own app in test mode. Playwright reuses a server
// already on 5730, and `npm run dev` there is in development: the ad
// consent bar covers the phone's buttons. So when 5730 is taken they take
// the first free port of 5732 to 5738 (5739 is the persona app's).
async function taken(port: number) {
  return (await up(port)) || (await up(port, "::1"));
}
async function e2ePort(): Promise<string | undefined> {
  if (process.env.E2E_PORT) return process.env.E2E_PORT;
  if (!(await taken(5730))) return undefined;
  for (let port = 5732; port <= 5738; port++) {
    if (!(await taken(port))) return String(port);
  }
  return undefined;
}

console.log("\npre-push 5/5  The smoke journeys\n");
const port = await e2ePort();
if (port)
  console.log(`5730 is taken (npm run dev?): the journeys use ${port}.\n`);
step(
  "e2e:smoke",
  run("npm", ["run", "e2e:smoke"], port ? { E2E_PORT: port } : {}) === 0,
  "\nA journey's own report: npx playwright show-report.",
);

console.log("\npre-push: all green.\n");
