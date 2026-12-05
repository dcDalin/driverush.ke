/**
 * The ports and settings of the end-to-end servers (`playwright.config.ts`):
 * the app on 5730, the persona journeys' own app on 5739, the stand-in
 * Paystack on 5738. In DriveRush's block of ports (5730-5742).
 *
 * Both apps run with a complete set of settings, as every environment does
 * (`app/lib/env/schema.ts`): the test environment's (`TEST_ENV`), with
 * Paystack answered by the stand-in. Supabase is the local stack's, read
 * from `.env` locally and from CI's own settings there, so it is left out.
 */
import { TEST_ENV } from "../../test/support/test-env";

/** E2E_PORT moves the app when 5730 is taken by another checkout's server. */
export const PORT = Number(process.env.E2E_PORT ?? 5730);
/** E2E_PERSONAS_PORT moves it when 5739 is taken by another checkout. */
export const PERSONAS_PORT = Number(process.env.E2E_PERSONAS_PORT ?? 5739);
/** E2E_FAKE_PAYSTACK_PORT moves it when 5738 is taken by another checkout. */
export const FAKE_PAYSTACK_PORT = Number(
  process.env.E2E_FAKE_PAYSTACK_PORT ?? 5738,
);

const {
  NODE_ENV: _node,
  SUPABASE_URL: _url,
  SUPABASE_PUBLISHABLE_KEY: _key,
  SUPABASE_SERVICE_ROLE_KEY: _service,
  ...shared
} = TEST_ENV;

function serverEnv(port: number) {
  return {
    ...shared,
    APP_ORIGIN: `http://localhost:${port}`,
    PAYSTACK_API_BASE: `http://127.0.0.1:${FAKE_PAYSTACK_PORT}`,
    MAILPIT_URL: process.env.MAILPIT_URL ?? shared.MAILPIT_URL,
  };
}

/** The app the first specs and the phones use. */
export const APP_SERVER_ENV = serverEnv(PORT);
/** The persona journeys' app: passes bought, nights run, on their own port. */
export const PERSONAS_ENV = serverEnv(PERSONAS_PORT);
