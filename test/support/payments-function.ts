/**
 * The Edge Function `payments` run in the test's own process (owner,
 * 2026-12-09: Paystack's webhook and the return page's question are
 * Supabase's). The route tests stub `fetch`; a call to
 * `<SUPABASE_URL>/functions/v1/payments/...` is answered here by the
 * function's own router and routes (`supabase/functions/payments/`), with
 * the same shared code (`confirmPayment`, the Paystack client) against the
 * local database and the test's stubbed Paystack. So a route test still
 * walks the whole path, site to function to database, without the local
 * stack's edge runtime (which serves the main checkout's code, with its own
 * Paystack).
 */
import { createClient } from "@supabase/supabase-js";

import type { Database, Json } from "~/database/types";
import { confirmPayment } from "~shared/payments/confirm.ts";
import { refundProcessed, verifyTransaction } from "~shared/paystack/client.ts";

import { handle } from "../../supabase/functions/payments/handler";
import { confirmMine } from "../../supabase/functions/payments/return-page";
import { paystackWebhook } from "../../supabase/functions/payments/webhook";
import { serviceClient } from "../db/helpers";

const PATH = "/functions/v1/payments/";

/** The function's answer when `url` is one of its routes, else null. */
export function answerAsPaymentsFunction(
  url: string,
  init: RequestInit | undefined,
  paystack: { secretKey: string; base: string },
): Promise<Response> | null {
  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  if (!url.startsWith(`${supabaseUrl}${PATH}`)) return null;
  const db = serviceClient();
  // The stubbed fetch, read when called (the test may stub it again).
  const config = {
    ...paystack,
    fetch: (...a: Parameters<typeof fetch>) => fetch(...a),
  };
  const confirm = (reference: string) =>
    confirmPayment(reference, {
      verify: (ref) => verifyTransaction(config, ref),
      settle: async ({ reference: ref, amountKes, feeKes, raw }) => {
        const { error } = await db.rpc("settle_payment", {
          p_reference: ref,
          p_amount_kes: amountKes,
          p_fee_kes: feeKes,
          p_raw: raw as Json,
        });
        return error ? error.message : null;
      },
      fail: async (ref, raw) => {
        const { error } = await db.rpc("fail_payment", {
          p_reference: ref,
          p_raw: raw as Json,
        });
        if (error) throw new Error(`fail_payment: ${error.message}`);
      },
    });
  return handle(new Request(url, init), {
    jobsSecret: crypto.randomUUID(),
    jobs: () => Promise.reject(new Error("no jobs in route tests")),
    webhook: (raw, headers) =>
      paystackWebhook(raw, headers, {
        secretKey: paystack.secretKey,
        confirm,
        refundProcessed: (reference) => refundProcessed(config, reference),
        refund: async (reference, raw) => {
          const { error } = await db.rpc("refund_payment", {
            p_reference: reference,
            p_raw: raw,
          });
          return error ? error.message : null;
        },
        log: () => {},
      }),
    confirm: (token, { reference }) =>
      confirmMine(token, reference, {
        myPayment: async (t, ref) => {
          const asThem = createClient<Database>(
            supabaseUrl,
            process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
            {
              auth: { persistSession: false, autoRefreshToken: false },
              global: { headers: { Authorization: `Bearer ${t}` } },
            },
          );
          const { data, error } = await asThem
            .from("payments")
            .select("status")
            .eq("provider", "paystack")
            .eq("provider_ref", ref)
            .maybeSingle();
          if (error) return "unauthorised";
          return data;
        },
        confirm,
      }),
  });
}
