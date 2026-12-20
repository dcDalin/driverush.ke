/**
 * Dependencies that must agree (in `npm run check`):
 *
 *   1. The Edge Functions' import map (`supabase/functions/deno.json`) pins
 *      the exact version the app has installed for every package both use:
 *      the shared email components (`supabase/functions/_shared/emails/`)
 *      render the same in Node and in Deno only if React and React Email
 *      are the same.
 *   2. npm's tree has no missing, invalid or peer-conflicting package.
 *      "extraneous" is left out: npm installs the WebAssembly build of
 *      sharp for its FreeBSD and WebContainers packages, skips those, and
 *      then calls the build extraneous. Harmless, and not ours to fix.
 *      So is "invalid" for a version the root `overrides` pin, when it
 *      fits the override: `@snaplet/seed` is the web app's, and `npm ls`
 *      does not carry the root's overrides into a workspace when it
 *      checks versions, so it calls the versions we chose on purpose
 *      (security fixes) invalid. Any other version of those is still a
 *      problem.
 *
 * `npm ls` exits 1 whenever it lists any problem, even one left out here,
 * so its answer is read from the failed run too.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");

type DenoConfig = { imports: Record<string, string> };

/** Overrides nest (`{ "@snaplet/seed": { "tar": "^7.5.21" } }`): every pin in them. */
function overridePins(
  overrides: Record<string, unknown>,
  pins = new Map<string, string[]>(),
): Map<string, string[]> {
  for (const [name, spec] of Object.entries(overrides)) {
    if (typeof spec === "string") {
      pins.set(name, [...(pins.get(name) ?? []), spec]);
    } else if (spec && typeof spec === "object") {
      overridePins(spec as Record<string, unknown>, pins);
    }
  }
  return pins;
}

/** `version` fits `spec`: an exact version, or a caret range (all ours are). */
function fits(version: string, spec: string): boolean {
  const parse = (v: string) => v.split(".").map((n) => Number.parseInt(n, 10));
  if (!spec.startsWith("^")) return version === spec;
  const have = parse(version);
  const want = parse(spec.slice(1));
  if (
    have.length !== 3 ||
    want.length !== 3 ||
    [...have, ...want].some(Number.isNaN)
  ) {
    return false;
  }
  // The caret keeps the first number that is not 0, and allows nothing older.
  const lead = want[0] !== 0 ? 0 : want[1] !== 0 ? 1 : 2;
  for (let i = 0; i <= lead; i += 1) if (have[i] !== want[i]) return false;
  for (let i = 0; i < 3; i += 1) {
    if (have[i]! > want[i]!) return true;
    if (have[i]! < want[i]!) return false;
  }
  return true;
}

function installed(name: string): string {
  const pkg = JSON.parse(
    readFileSync(join(ROOT, "node_modules", name, "package.json"), "utf8"),
  ) as { version: string };
  return pkg.version;
}

const problems: string[] = [];

// 1. Deno pins the versions the app runs.
const deno = JSON.parse(
  readFileSync(join(ROOT, "supabase/functions/deno.json"), "utf8"),
) as DenoConfig;
for (const [name, spec] of Object.entries(deno.imports)) {
  const npm = /^npm:(@?[^@]+)@([^/]+)/.exec(spec);
  if (!npm) continue;
  const [, pkg, version] = npm;
  if (!pkg || !version) continue;
  let have: string;
  try {
    have = installed(pkg);
  } catch {
    problems.push(`deno.json imports ${pkg}, which the app does not install.`);
    continue;
  }
  if (have !== version) {
    problems.push(
      `deno.json pins ${name} to ${pkg}@${version}; the app has ${have}. Make them the same.`,
    );
  }
}

// 2. npm's own view of the tree.
function npmLs(): string {
  try {
    return execFileSync("npm", ["ls", "--all", "--json"], {
      cwd: ROOT,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (error) {
    // It exits 1 when it lists any problem; its answer is still there.
    const stdout = (error as { stdout?: unknown }).stdout;
    if (typeof stdout === "string" && stdout.trim().startsWith("{")) {
      return stdout;
    }
    throw error;
  }
}

const root = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  overrides?: Record<string, unknown>;
};
const pins = overridePins(root.overrides ?? {});
/** "invalid: tar@7.5.24 /path" for a version the overrides pin and it fits. */
function pinned(problem: string): boolean {
  const found = /^invalid: (@?[^@\s]+)@(\S+)/.exec(problem);
  if (!found) return false;
  const [, name, version] = found;
  if (!name || !version) return false;
  return (pins.get(name) ?? []).some((spec) => fits(version, spec));
}

const tree = JSON.parse(npmLs()) as { problems?: string[] };
for (const problem of tree.problems ?? []) {
  if (problem.startsWith("extraneous:") || pinned(problem)) continue;
  problems.push(`npm: ${problem}`);
}

if (problems.length > 0) {
  console.error(["Dependencies disagree:", ...problems].join("\n  "));
  process.exit(1);
}
console.log("Dependencies agree.");
