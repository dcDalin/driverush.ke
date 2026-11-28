/**
 * The ledger's nightly work (owner, 2026-11-28):
 *
 *   1. Revenue: what each running pass earned by the end of today moves
 *      from unearned to revenue (`ledger_recognise`; a missed night is
 *      caught up, a second run posts only what is new).
 *   2. Payouts: Paystack's settlements of the last 7 days, DriveRush's own
 *      and each school's subaccount, recorded once each and posted from
 *      "at Paystack" to the bank, checked against the sales they pay out.
 */
import { getSupabaseServiceClient } from "~/database/supabase/service.server";
import type { Json } from "~/database/types";
import { today } from "~/lib/ledger/dates";
import { getPaystackEnv, paymentsEnabled } from "~/lib/payments/env.server";
import {
  listSettlements,
  settlementReferences,
} from "~/lib/payments/paystack.server";

const DAYS_BACK = 7;

export async function recogniseRevenue(asOf = today()) {
  const { data, error } = await getSupabaseServiceClient().rpc(
    "ledger_recognise",
    { p_as_of: asOf },
  );
  if (error) throw error;
  return { passes: data };
}

export async function importPayouts(now = Date.now()) {
  if (!paymentsEnabled()) return { imported: 0, skipped: "payments off" };
  const db = getSupabaseServiceClient();
  const { secretKey } = getPaystackEnv();
  const from = today(now - DAYS_BACK * 864e5);
  const { data: schools, error } = await db
    .from("school_payment_settings")
    .select("paystack_subaccount_code")
    .not("paystack_subaccount_code", "is", null);
  if (error) throw error;
  const accounts = [
    "none",
    ...(schools ?? [])
      .map((s) => s.paystack_subaccount_code!)
      .filter((code) => !code.startsWith("ACCT_demo_")),
  ];
  let imported = 0;
  const problems: string[] = [];
  for (const subaccount of accounts) {
    let payouts;
    try {
      payouts = await listSettlements(secretKey, { subaccount, from });
    } catch (e) {
      problems.push(`${subaccount}: ${e instanceof Error ? e.message : e}`);
      continue;
    }
    for (const payout of payouts) {
      const refs =
        payout.status === "success"
          ? await settlementReferences(secretKey, payout.id).catch(() => [])
          : [];
      const recorded = await db.rpc("ledger_record_settlement", {
        p_paystack_id: payout.id,
        p_subaccount_code: subaccount === "none" ? "" : subaccount,
        p_amount_kes: payout.amountKes,
        p_fees_kes: payout.feesKes,
        p_settled_on: payout.settledOn,
        p_status: payout.status,
        p_payment_refs: refs,
        p_raw: payout.raw as Json,
      });
      if (recorded.error)
        problems.push(`${payout.id}: ${recorded.error.message}`);
      else imported += 1;
    }
  }
  if (problems.length) console.error("[ledger] payouts:", problems.join("; "));
  return { imported, problems: problems.length };
}
