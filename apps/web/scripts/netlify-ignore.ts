/**
 * Netlify's ignore command (`netlify.toml` `build.ignore`): a push to `main`
 * that changes nothing the site is built from is not built or deployed
 * (owner, 2026-12-10). Each deploy costs build credits and a fresh download
 * of the changed files for every returning learner.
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
  /^research_notes\//,
  /^\.husky\//,
  /^\.claude\//,
  /^\.github\//,
  // The live classes app is Cloudflare's (docs/live/), never this site's.
  /^apps\/live\//,
  /^apps\/web\/(seed|e2e|test|marketing)\//,
  /^supabase\/(tests|migrations|schemas|seeds|snippets|templates)\//,
  /^supabase\/config\.toml$/,
  // The Edge Functions are Supabase's, except `_shared`, which the site
  // imports (`~shared/...`).
  /^supabase\/functions\/(?!_shared\/)/,
  /\.test\.tsx?$/,
  /\.md$/,
  // Tooling the build never reads (owner, 2026-12-15: a deploy is 15 of
  // Netlify's 1,000 monthly credits, and a lint or script change cost one).
  // The build runs only `apps/web/scripts/upload-sourcemaps.mjs`; the app
  // imports nothing from a `scripts/` folder.
  /^scripts\//,
  /^apps\/web\/scripts\/(?!upload-sourcemaps\.mjs$)/,
  /(^|\/)eslint\.config\.js$/,
  /^\.prettierrc$/,
  /^\.prettierignore$/,
  /^\.editorconfig$/,
  /^\.gitignore$/,
  /^apps\/web\/\.env\.example$/,
  /^apps\/web\/playwright\.config\.ts$/,
  /(^|\/)vitest\.config\.ts$/,
  /^tsconfig\.json$/,
  /^packages\/(eslint-config)\//,
];

export function needsBuild(files: readonly string[]): boolean {
  if (files.length === 0) return true;
  return files.some((file) => !NOT_BUILT.some((rule) => rule.test(file)));
}

function changedFiles(): string[] | null {
  // The commit of the last deploy Netlify built (none on the first).
  const previous = process.env.CACHED_COMMIT_REF;
  const current = process.env.COMMIT_REF ?? "HEAD";
  if (!previous || previous === current) return null;
  try {
    const out = execFileSync(
      "git",
      ["diff", "--name-only", previous, current],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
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
