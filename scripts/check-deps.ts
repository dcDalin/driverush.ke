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
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");

type DenoConfig = { imports: Record<string, string> };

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
const out = execFileSync("npm", ["ls", "--all", "--json"], {
  cwd: ROOT,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
  stdio: ["ignore", "pipe", "ignore"],
});
const tree = JSON.parse(out) as { problems?: string[] };
for (const problem of tree.problems ?? []) {
  if (!problem.startsWith("extraneous:")) problems.push(`npm: ${problem}`);
}

if (problems.length > 0) {
  console.error(["Dependencies disagree:", ...problems].join("\n  "));
  process.exit(1);
}
console.log("Dependencies agree.");
