/**
 * Vercel's "Ignored Build Step" (`vercel.json` `ignoreCommand`): a push to
 * `main` that changes nothing the site is built from is not built or
 * deployed (owner, 2026-12-10). Each deploy costs build minutes, a headless
 * visit by Vercel's screenshotter (about 460 requests) and a fresh download
 * of the changed files for every returning learner, all on the free plan's
 * limits (`docs/deploying.md`, Vercel's free limits).
 *
 * Exit 0 skips the build, exit 1 builds. Anything unsure builds: no earlier
 * deploy known, a commit the shallow clone lacks, or a file not on the list.
 * Supabase's own integration still applies migrations from the same push.
 *
 * Runs before `npm install`, so Node's own modules only (Node 24 runs the
 * TypeScript as it is).
 */
import { execFileSync } from "node:child_process";

/** Files the site is never built from. */
const NOT_BUILT: readonly RegExp[] = [
  /^docs\//,
  /^reports\//,
  /^seed\//,
  /^e2e\//,
  /^test\//,
  /^\.husky\//,
  /^\.claude\//,
  /^\.github\//,
  /^supabase\/(tests|migrations|schemas|seeds|snippets|templates)\//,
  /^supabase\/config\.toml$/,
  // The Edge Functions are Supabase's, except `_shared`, which the site
  // imports (`~shared/...`).
  /^supabase\/functions\/(?!_shared\/)/,
  /\.test\.tsx?$/,
  /\.md$/,
];

export function needsBuild(files: readonly string[]): boolean {
  if (files.length === 0) return true;
  return files.some((file) => !NOT_BUILT.some((rule) => rule.test(file)));
}

function changedFiles(): string[] | null {
  const previous = process.env.VERCEL_GIT_PREVIOUS_SHA;
  if (!previous) return null;
  try {
    const out = execFileSync("git", ["diff", "--name-only", previous, "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return out.split("\n").filter(Boolean);
  } catch {
    // The shallow clone lacks the last deployed commit: build.
    return null;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = changedFiles();
  if (files && !needsBuild(files)) {
    console.log(`Skipping the build: ${files.length} file(s), none built.`);
    process.exit(0);
  }
  console.log("Building.");
  process.exit(1);
}
