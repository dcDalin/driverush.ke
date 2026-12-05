/**
 * Prints the test environment's settings (`test/support/test-env.ts`) as
 * `KEY=value` lines, for CI to add to its own (`.github/workflows/ci.yml`):
 * the build and the end-to-end servers start with a complete set, as every
 * environment does. Supabase's and Mailpit's are left out: CI's are its
 * local stack's.
 *
 *   npx tsx scripts/test-env.ts >> "$GITHUB_ENV"
 */
import { TEST_ENV } from "../test/support/test-env";

const OWN = new Set([
  "NODE_ENV",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "MAILPIT_URL",
]);

for (const [key, value] of Object.entries(TEST_ENV)) {
  if (!OWN.has(key)) console.log(`${key}=${value}`);
}
