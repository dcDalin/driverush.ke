/**
 * The ports and settings of the persona specs' servers (`playwright.config.ts`):
 * the app on 5739, the fake Paystack on 5738, the nightly
 * job's secret. In DriveRush's block of ports (5730-5742).
 */
/** E2E_PERSONAS_PORT moves it when 5739 is taken by another checkout. */
export const PERSONAS_PORT = Number(process.env.E2E_PERSONAS_PORT ?? 5739);
/** E2E_FAKE_PAYSTACK_PORT moves it when 5738 is taken by another checkout. */
export const FAKE_PAYSTACK_PORT = Number(
  process.env.E2E_FAKE_PAYSTACK_PORT ?? 5738,
);

export const PERSONAS_ENV = {
  PAYSTACK_SECRET_KEY: "sk_test_e2e_fake",
  // The timestamped Paystack-Signature, checked first, as on the real thing.
  PAYSTACK_WEBHOOK_SECRET: "whsec_e2e_fake_0123456789",
  PAYSTACK_API_BASE: `http://127.0.0.1:${FAKE_PAYSTACK_PORT}`,
  APP_ORIGIN: `http://localhost:${PERSONAS_PORT}`,
  CRON_SECRET: "e2e-cron-secret-0123456789",
  MAILPIT_URL: process.env.MAILPIT_URL ?? "http://127.0.0.1:54724",
  // Theory on (a dev server reads it; a CI build has what it was built
  // with): the journeys through lessons skip themselves when it is off.
  VITE_THEORY: process.env.VITE_THEORY ?? "on",
};
