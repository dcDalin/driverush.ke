/**
 * Vercel's build (`npm run vercel-build`, vercel.json `buildCommand`).
 * Production first brings the live project's course catalog and
 * notification kinds up to this commit (scripts/catalog-push.ts), with the
 * Supabase keys the Vercel and Supabase integration keeps in Vercel; then
 * the site is built. A failed push fails the deploy: the site never ships a
 * lesson the database does not know.
 *
 * The migrations are applied by Supabase's GitHub integration on the same
 * push, in no set order with this build: a deploy that ran ahead of a
 * migration the catalog needs fails here, and Redeploy fixes it.
 */
import { spawnSync } from "node:child_process";

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.VERCEL_ENV === "production") {
  // Catalog and kinds only: the jobs are set up by `npm run setup:production`.
  const { NOTIFICATION_EMAILS_SECRET: _jobs, ...env } = process.env;
  const result = spawnSync("npx", ["tsx", "scripts/catalog-push.ts"], {
    stdio: "inherit",
    env,
  });
  if (result.status !== 0) {
    console.error(
      "The catalog push failed. If Supabase is still applying this push's migrations, Redeploy once they finish.",
    );
    process.exit(result.status ?? 1);
  }
}

run("npm", ["run", "build"]);
