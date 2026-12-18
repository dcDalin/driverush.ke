/**
 * A complete set of settings for the tests (`app/lib/env/schema.ts`): the
 * test environment, the local stack's Mailpit
 * and its "Stop these emails" secret. Suites against the local stack keep
 * its real Supabase values (`test/routes/setup.ts`, `e2e/support/env.ts`);
 * the rest come from here.
 */
export const TEST_ENV = {
  NODE_ENV: "test",
  APP_ENV: "test",
  APP_ORIGIN: "http://localhost:5730",
  SUPABASE_URL: "http://127.0.0.1:54721",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test_only",
  SUPABASE_SECRET_KEY: "sb_secret_test_only",
  GOOGLE_OAUTH_CLIENT_ID: "test-only.apps.googleusercontent.com",
  GOOGLE_OAUTH_SECRET: "GOCSPX-test-only",
  SESSION_SECRET: "test-session-secret-0123456789abcdef",
  HONEYPOT_SECRET: "test-honeypot-secret-0123456789abcdef",
  // The local stack's own (`supabase/config.toml`, `[edge_runtime.secrets]`).
  EMAIL_TOKEN_SECRET: "local-email-token-secret-not-for-production-use",
  POSTHOG_PROJECT_TOKEN: "phc_test_only",
  POSTHOG_HOST: "https://us.i.posthog.com",
  GA_MEASUREMENT_ID: "G-TEST000000",
  META_PIXEL_ID: "1000000000000000",
  TIKTOK_PIXEL_ID: "TESTPIXEL000000000",
  // The local pair's public half (`supabase/functions/.env`).
  VAPID_PUBLIC_KEY:
    "BELlXwgo9eZJ-yj0Cm3OcFnVxEXfrO3cQivYY0TnAmbMQhEsG1K99BVVTLjbbcB8QcrVlS30BzeUpbotrrvRUC8",
} as const;

/**
 * The tests' Paystack (stubbed `fetch`), as the Edge Function `payments`
 * sees it when the route tests run it in their own process
 * (`test/support/payments-function.ts`): a loopback stand-in and its key.
 */
export const TEST_PAYSTACK = "http://127.0.0.1:5738";
export const TEST_PAYSTACK_KEY = "sk_test_e2e_fake";
