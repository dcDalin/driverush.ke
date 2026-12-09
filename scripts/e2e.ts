/**
 * The end-to-end journeys in one command, from a fresh database
 * (`docs/testing.md`):
 *
 *   npm run e2e:all             every journey at full speed, desktop and
 *                               phone, as CI runs them
 *   npm run e2e:tour            every journey at human speed in a real
 *                               browser, each step captioned (who acts, and
 *                               what they do): the way to learn DriveRush's
 *                               people and their tasks
 *   npm run e2e:tour -- e2e/specs/personas/owner-gets-ready.spec.ts
 *                               ...only that journey (any Playwright
 *                               arguments: a spec, `-g "renews"`, ...)
 *
 * Each run:
 *   1. checks the test ports are free (5730 the app, 5739 the persona app):
 *      an earlier run or `npm run dev` would clash (the stand-in Paystack
 *      on 5751 is shared: `npm run dev`'s is used when it runs);
 *   2. reseeds the local database with the full demo
 *      (`npm run db:seed -- --yes`: reset, the test personas, the demo
 *      schools), as CI does, so every journey starts from the same place;
 *   3. runs Playwright: `e2e:all` all four projects; `e2e:tour` the desktop
 *      ones (`app`, `personas`) in teaching mode (`e2e/support/teach.ts`).
 *
 * The tour's pace: E2E_SLOWMO (milliseconds between actions, default 700)
 * and E2E_TEACH_PAUSE (milliseconds each caption stays, default 3000), for
 * example `E2E_SLOWMO=1000 npm run e2e:tour`.
 *
 * Needs the local Supabase stack (`npm run db:start`) and this branch's
 * code: run it from the folder the tests are in.
 */
import { spawnSync } from "node:child_process";
import { connect } from "node:net";

const mode = process.argv[2];
const extra = process.argv.slice(3);
if (mode !== "all" && mode !== "tour") {
  console.error("Usage: tsx scripts/e2e.ts all|tour [playwright arguments]");
  process.exit(2);
}

const PORTS = [
  [5730, "the app (or `npm run dev`)"],
  [5739, "the persona app"],
] as const;

/** Whether something answers on a local port. */
function inUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "localhost" });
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

function run(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  return result.status ?? 1;
}

const busy = [];
for (const [port, what] of PORTS) {
  if (await inUse(port)) busy.push(`  ${port}: ${what}`);
}
if (busy.length > 0) {
  console.error(
    [
      "These ports are in use; stop what runs there (an earlier test run, `npm run dev`, UI mode) and try again:",
      ...busy,
    ].join("\n"),
  );
  process.exit(1);
}

console.log("\n1/2  Reseeding the local database with the full demo\n");
if (run("npm", ["run", "db:seed", "--", "--yes"]) !== 0) {
  console.error(
    "\nThe seed failed. Is the local stack running (`npm run db:start`), and are you in the folder with this branch's code?",
  );
  process.exit(1);
}

if (mode === "all") {
  console.log("\n2/2  Every journey, desktop and phone, at full speed\n");
  process.exit(run("npx", ["playwright", "test", ...extra]));
}

console.log(
  "\n2/2  The tour: every journey at human speed, each step captioned\n",
);
// Desktop only unless a project is asked for: the phone projects walk the
// same journeys again.
const projects = extra.some((arg) => arg.startsWith("--project"))
  ? []
  : // `--project=x`: a bare `--project x` would take a spec after it as a project.
    ["--project=app", "--project=personas"];
process.exit(
  run("npx", ["playwright", "test", ...projects, ...extra], {
    E2E_TEACH: "1",
    E2E_SLOWMO: process.env.E2E_SLOWMO ?? "700",
    E2E_TEACH_PAUSE: process.env.E2E_TEACH_PAUSE ?? "3000",
  }),
);
