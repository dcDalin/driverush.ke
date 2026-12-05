/**
 * The public settings, read the same way on the server and in the browser:
 * the server sets `globalThis.ENV` when it checks its settings
 * (`env.server.ts`), and every page carries it to the browser as
 * `window.ENV` in its `<head>` (`root.tsx`), before any module runs. Never
 * `import.meta.env`: the values are the deployment's, not the build's.
 */
import { type ClientEnv, clientEnvSchema } from "./schema";

declare global {
  // The page's settings (`root.tsx`); the server's own (`env.server.ts`).
  var ENV: ClientEnv | undefined;
}

let checked: ClientEnv | null = null;

export function clientEnv(): ClientEnv {
  if (checked) return checked;
  const result = clientEnvSchema.safeParse(globalThis.ENV);
  if (!result.success) {
    throw new Error(
      "The page has no settings (window.ENV): the server did not start with them. See .env.example.",
    );
  }
  checked = result.data;
  return checked;
}

/** The script that hands the browser its settings, first in `<head>`. */
export function clientEnvScript(env: ClientEnv): string {
  return `window.ENV=${JSON.stringify(env).replace(/</g, "\\u003c")};`;
}

/** Tests set their own settings (`test/env-setup.ts`). */
export function forgetClientEnv() {
  checked = null;
}
