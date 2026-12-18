/**
 * The Edge Function `payments` run in the test's own process (owner,
 * 2026-12-09: every Paystack call is Supabase's). The route tests stub
 * `fetch`; a call to `<SUPABASE_URL>/functions/v1/payments/...` is answered
 * here by the function's own router and wiring
 * (`supabase/functions/payments/handler.ts`, `routes.ts`) against the local
 * database and the test's stubbed Paystack. So a route test still walks the
 * whole path, site to function to database to Paystack, without the local
 * stack's edge runtime (which may serve another checkout's code).
 */
import { handle } from "../../../../supabase/functions/payments/handler";
import { buildRoutes } from "../../../../supabase/functions/payments/routes";
import { TEST_PAYSTACK, TEST_PAYSTACK_KEY } from "./test-env";

const PATH = "/functions/v1/payments/";

/** The stubbed fetch, read when called (the test may stub it again). */
const stubbedFetch: typeof fetch = (...a) => fetch(...a);

function routes(secretKey: string, base: string) {
  return buildRoutes(
    {
      SUPABASE_URL: process.env.SUPABASE_URL ?? "",
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SECRET_KEY ?? "",
      SUPABASE_ANON_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
      PAYSTACK_SECRET_KEY: secretKey,
      PAYMENT_JOBS_SECRET: "route-tests-jobs-secret",
      // The function's SITE_URL is the site's own address, as live.
      SITE_URL: process.env.APP_ORIGIN ?? "http://localhost:5730",
      PAYSTACK_API_BASE: base,
    },
    { fetch: stubbedFetch, log: () => {} },
  );
}

/** The function's answer when `url` is one of its routes, else null. */
export function answerAsPaymentsFunction(
  url: string,
  init: RequestInit | undefined,
  paystack: { secretKey: string; base: string } = {
    secretKey: TEST_PAYSTACK_KEY,
    base: TEST_PAYSTACK,
  },
): Promise<Response> | null {
  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  if (!url.startsWith(`${supabaseUrl}${PATH}`)) return null;
  return handle(
    new Request(url, init),
    routes(paystack.secretKey, paystack.base),
  );
}

/** Paystack's webhook, as Paystack posts it, to the function. */
export function postPaystackWebhook(
  body: string,
  signature: string | null,
  paystack?: { secretKey: string; base: string },
): Promise<Response> {
  const url = `${process.env.SUPABASE_URL ?? ""}${PATH}webhook`;
  const answer = answerAsPaymentsFunction(
    url,
    {
      method: "POST",
      headers: signature ? { "x-paystack-signature": signature } : {},
      body,
    },
    paystack,
  );
  if (!answer) throw new Error("SUPABASE_URL is not set");
  return answer;
}
