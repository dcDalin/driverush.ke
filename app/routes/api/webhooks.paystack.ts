/**
 * POST /api/webhooks/paystack: Paystack's old webhook address, kept for one
 * release while Paystack's dashboard is moved to Supabase (owner,
 * 2026-12-09): the Edge Function `payments` (`/webhook`) checks the
 * signature and does the work. This route only hands it the raw body and
 * the signature, untouched, and answers Paystack with the function's
 * status (500 asks Paystack to send it again). It reads no session and
 * writes nothing.
 */
import { getServerEnv } from "~/lib/env/env.server";

import type { Route } from "./+types/webhooks.paystack";

export async function action({ request }: Route.ActionArgs) {
  const signature = request.headers.get("x-paystack-signature");
  if (!signature) return new Response(null, { status: 401 });
  try {
    const answer = await fetch(
      `${getServerEnv().SUPABASE_URL}/functions/v1/payments/webhook`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-paystack-signature": signature,
        },
        body: await request.text(),
        signal: AbortSignal.timeout(25_000),
      },
    );
    return new Response(null, { status: answer.status });
  } catch {
    return new Response(null, { status: 500 });
  }
}
