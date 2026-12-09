/**
 * `npm run dev`: the app, and the stand-in Paystack it pays on (owner,
 * 2026-12-05: payments are mocked in local development; production runs on
 * Paystack itself). The settings are checked first (`app/lib/env/schema.ts`):
 * development must point PAYSTACK_API_BASE at this computer, and the
 * stand-in (`e2e/support/fake-paystack.ts`) is started there, sending its
 * webhooks to the local Supabase's `payments` function (as Paystack sends
 * them to the hosted one), signed with PAYSTACK_SECRET_KEY as Paystack
 * signs. The function holds the same key (supabase/functions/.env).
 *
 * Every argument goes to `react-router dev` (`npm run dev -- --port 5731`).
 */
import { type ChildProcess, spawn } from "node:child_process";

import { loadEnv } from "vite";

import { parseServerEnv } from "../app/lib/env/schema";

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
const paystack = new URL(env.PAYSTACK_API_BASE);
children.push(
  spawn("npx", ["tsx", "e2e/support/fake-paystack.ts"], {
    stdio: ["ignore", "inherit", "inherit"],
    env: {
      ...process.env,
      FAKE_PAYSTACK_PORT: paystack.port,
      PAYSTACK_SECRET_KEY: env.PAYSTACK_SECRET_KEY,
      APP_WEBHOOK_URL: `${env.SUPABASE_URL}/functions/v1/payments/webhook`,
    },
  }),
);
console.log(
  `Payments: the stand-in Paystack on ${paystack.origin} (production pays on Paystack itself).`,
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
