/**
 * `npm run env:check`: checks this computer's settings (`.env`, `.env.local`
 * and the shell's) the way the app will (`app/lib/env/schema.ts`), and says
 * what is missing or wrong. `-- --mode production` checks the production
 * files (`.env.production`), as `npm run build` reads them.
 */
import { loadEnv } from "vite";

import { parseServerEnv } from "../app/lib/env/schema";

const at = process.argv.indexOf("--mode");
const mode = at >= 0 ? (process.argv[at + 1] ?? "development") : "development";

try {
  const env = parseServerEnv({
    ...loadEnv(mode, process.cwd(), ""),
    ...process.env,
  });
  console.log(
    `Every setting is here (${mode} files, APP_ENV=${env.APP_ENV}, Paystack ${env.PAYSTACK_SECRET_KEY.slice(0, 8)}…).`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
