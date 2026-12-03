/**
 * `npm run dev`: the app as the real world has it (owner, 2026-12-03: no
 * switch that turns passes off; local runs sign in and pay as people do).
 * Unless real Paystack test keys are set (`PAYSTACK_SECRET_KEY`), it starts
 * the stand-in Paystack the end-to-end tests use (`e2e/support/fake-paystack.ts`)
 * on its own port and points the app at it, so a pass can be bought, its
 * webhook lands, and the school's split is booked, all on this computer.
 *
 * Every argument goes to `react-router dev` (`npm run dev -- --port 5736`).
 */
import { type ChildProcess, spawn } from "node:child_process";

const args = process.argv.slice(2);
const portAt = args.indexOf("--port");
const appPort = portAt >= 0 ? Number(args[portAt + 1]) : 5730;
/** The stand-in's port: the app's plus 20, above DriveRush's block (5730-5742). */
const fakePort = Number(process.env.DEV_PAYSTACK_PORT ?? appPort + 20);

const children: ChildProcess[] = [];
const env: NodeJS.ProcessEnv = { ...process.env };

if (!process.env.PAYSTACK_SECRET_KEY) {
  const fake = {
    PAYSTACK_SECRET_KEY: "sk_test_local_dev",
    PAYSTACK_WEBHOOK_SECRET: "whsec_local_dev_0123456789",
  };
  Object.assign(env, fake, {
    PAYSTACK_API_BASE: `http://127.0.0.1:${fakePort}`,
  });
  children.push(
    spawn("npx", ["tsx", "e2e/support/fake-paystack.ts"], {
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        ...process.env,
        ...fake,
        FAKE_PAYSTACK_PORT: String(fakePort),
        APP_WEBHOOK_URL: `http://localhost:${appPort}/api/webhooks/paystack`,
      },
    }),
  );
  console.log(
    `Payments: the local stand-in Paystack on ${fakePort} (set PAYSTACK_SECRET_KEY to use real test keys).`,
  );
}

const app = spawn("npx", ["react-router", "dev", ...args], {
  stdio: "inherit",
  env,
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
