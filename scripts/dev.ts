/**
 * `npm run dev`: the app, and the stand-in Paystack the local Supabase
 * pays on (owner, 2026-12-05: payments are mocked in local development;
 * production runs on Paystack itself). The settings are checked first
 * (`app/lib/env/schema.ts`). The site never calls Paystack (owner,
 * 2026-12-09): the local `payments` function does, at the stand-in's
 * address and with its key (supabase/functions/.env); the stand-in
 * (`e2e/support/fake-paystack.ts`) sends its webhooks back to that
 * function, signed with the same key, as Paystack does to the hosted one.
 *
 * Every argument goes to `react-router dev` (`npm run dev -- --port 5731`).
 */
import { type ChildProcess, spawn } from "node:child_process";

import { loadEnv } from "vite";

import { parseServerEnv } from "../app/lib/env/schema";
import { FAKE_PAYSTACK_PORT, LOCAL_PAYSTACK_KEY } from "../e2e/support/env";

let env;
try {
  env = parseServerEnv({
    ...loadEnv("development", process.cwd(), ""),
    ...process.env,
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const children: ChildProcess[] = [];
children.push(
  spawn("npx", ["tsx", "e2e/support/fake-paystack.ts"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: {
      ...process.env,
      FAKE_PAYSTACK_PORT: String(FAKE_PAYSTACK_PORT),
      PAYSTACK_SECRET_KEY: LOCAL_PAYSTACK_KEY,
      APP_WEBHOOK_URL: `${env.SUPABASE_URL}/functions/v1/payments/webhook`,
    },
  }),
);
console.log(
  `Payments: the stand-in Paystack on http://127.0.0.1:${FAKE_PAYSTACK_PORT}, for the local payments function (production pays on Paystack itself).`,
);

const app = spawn("npx", ["react-router", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
});
children.push(app);

const stop = () => {
  for (const child of children) child.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
app.on("exit", (code) => {
  stop();
  process.exit(code ?? 0);
});
