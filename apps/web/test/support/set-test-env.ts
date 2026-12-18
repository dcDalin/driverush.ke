/**
 * Changes some settings for a test file, and has the app read them again
 * (the settings are checked once and kept, `app/lib/env/env.server.ts`). A
 * setting is never deleted: every one is required, so a test sets the value
 * it needs instead.
 */
import { forgetServerEnv, initEnv } from "~/lib/env/env.server";

export function setTestEnv(values: Record<string, string>) {
  Object.assign(process.env, values);
  forgetServerEnv();
  initEnv();
}
