/**
 * Every Vitest project starts with a complete, checked set of settings, as
 * the app does (`entry.server.tsx`): what the project already set (the
 * local stack's Supabase values) stays, the rest is `TEST_ENV`.
 */
import { initEnv } from "~/lib/env/env.server";

import { TEST_ENV } from "./support/test-env";

for (const [key, value] of Object.entries(TEST_ENV)) process.env[key] ??= value;
initEnv();
