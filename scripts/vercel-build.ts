/**
 * Vercel's build (`npm run vercel-build`, vercel.json `buildCommand`): only
 * builds the site. It writes nothing to the database (owner, 2026-12-09):
 * the course catalog and the notification kinds are migrations
 * (`npm run catalog:build`, `npm run notifications:build`;
 * scripts/lib/data-migrations.ts), applied by Supabase's GitHub integration
 * on the same push, in order with the schema they need.
 */
import { spawnSync } from "node:child_process";

const result = spawnSync("npm", ["run", "build"], { stdio: "inherit" });
if (result.status !== 0) process.exit(result.status ?? 1);
