/**
 * Edge Function `payments` (owner, 2026-12-09): DriveRush's Paystack calls,
 * routed in handler.ts. Settings are checked once per worker
 * (`PaymentsEnv`); the database is reached with the service role through
 * service-role-only functions, typed by the generated `Database`.
 */
import { createClient } from "@supabase/supabase-js";

import type { JobsRequest, JobsResult } from "../_shared/contracts/payments.ts";
import type { Database } from "../_shared/database.types.ts";
import { PaymentsEnv, readEnv } from "../_shared/deno/env.ts";
import { paystackBase } from "../_shared/paystack/client.ts";
import { handle } from "./handler.ts";
import { importPayouts, type JobDeps, reconcile } from "./jobs.ts";

const settings = readEnv(PaymentsEnv, Deno.env.toObject());

function jobDeps(env: PaymentsEnv): JobDeps {
  const db = createClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return {
    paystack: {
      secretKey: env.PAYSTACK_SECRET_KEY,
      base: paystackBase(env.PAYSTACK_API_BASE),
    },
    claimChecks: async (limit) => {
      const { data, error } = await db.rpc("claim_payment_checks", {
        p_limit: limit,
      });
      if (error) throw new Error(`claim_payment_checks: ${error.message}`);
      return data ?? [];
    },
    settle: async ({ reference, amountKes, feeKes, raw }) => {
      const { error } = await db.rpc("settle_payment", {
        p_reference: reference,
        p_amount_kes: amountKes,
        p_fee_kes: feeKes,
        p_raw: raw,
      });
      return error ? error.message : null;
    },
    fail: async (reference, raw) => {
      const { error } = await db.rpc("fail_payment", {
        p_reference: reference,
        p_raw: raw,
      });
      if (error) throw new Error(`fail_payment: ${error.message}`);
    },
    payoutAccounts: async () => {
      const { data, error } = await db.rpc("payout_accounts");
      if (error) throw new Error(`payout_accounts: ${error.message}`);
      return data ?? [];
    },
    recordedSettlements: async (ids) => {
      const { data, error } = await db.rpc("recorded_settlements", {
        p_ids: ids,
      });
      if (error) throw new Error(`recorded_settlements: ${error.message}`);
      return data ?? [];
    },
    recordSettlement: async (record) => {
      const { error } = await db.rpc("ledger_record_settlement", {
        p_paystack_id: record.paystackId,
        p_subaccount_code: record.subaccount,
        p_amount_kes: record.amountKes,
        p_fees_kes: record.feesKes,
        p_settled_on: record.settledOn,
        p_status: record.status,
        p_payment_refs: record.paymentRefs,
        p_raw: record.raw,
      });
      return error ? error.message : null;
    },
    now: () => Date.now(),
    log: (line) => console.error(line),
  };
}

// Made once per worker: the settings, then one database client.
const ready = settings.ok
  ? {
      jobsSecret: settings.env.PAYMENT_JOBS_SECRET,
      deps: jobDeps(settings.env),
    }
  : null;
if (!settings.ok) {
  console.error(
    `[payments] settings missing or wrong: ${settings.problems.join(", ")}`,
  );
}

Deno.serve((request) => {
  if (!ready) return Response.json({ error: "settings" }, { status: 500 });
  const { jobsSecret, deps } = ready;
  return handle(request, {
    jobsSecret,
    jobs: async (job: JobsRequest): Promise<JobsResult> => {
      const result =
        job.task === "reconcile"
          ? await reconcile(deps)
          : await importPayouts(deps);
      console.log(JSON.stringify(result));
      return result;
    },
  });
});
