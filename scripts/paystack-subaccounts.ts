/**
 * `npm run paystack:subaccounts`: makes the local demo schools payable on
 * Paystack's real test mode (owner, 2026-12-05: local mimics production).
 *
 * The seeds give each school a made-up subaccount code (`ACCT_demo_…`,
 * `ACCT_local_…`), which the end-to-end stand-in Paystack accepts but the
 * real Paystack refuses at checkout. This swaps each for a real test-mode
 * subaccount, made the way staff approving a bank makes one
 * (`app/lib/payments/paystack.server.ts`), and reuses one it made before (by
 * business name) so reseeding does not pile them up in Paystack.
 *
 * Run it after `npm run db:seed` or `npm run db:reset`. It refuses anything
 * but the local stack, `APP_ENV=development` and an `sk_test_` key.
 */
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "vite";

import type { Database } from "../app/database/types";
import { initEnv } from "../app/lib/env/env.server";
import {
  createSubaccount,
  listKenyanBanks,
} from "../app/lib/payments/paystack.server";

/** Paystack's test-mode account number; test mode moves no money. */
const TEST_ACCOUNT = "0000000000";
const MADE_UP = /^ACCT_(demo|local)_/;

const env = initEnv({
  ...loadEnv("development", process.cwd(), ""),
  ...process.env,
});
const host = new URL(env.SUPABASE_URL).hostname;
if (
  env.APP_ENV !== "development" ||
  !["127.0.0.1", "localhost"].includes(host)
) {
  console.error(
    `Refusing: this is for the local stack in development (APP_ENV=${env.APP_ENV}, ${host}).`,
  );
  process.exit(1);
}
if (!env.PAYSTACK_SECRET_KEY.startsWith("sk_test_")) {
  console.error("Refusing: only Paystack test-mode keys (sk_test_…).");
  process.exit(1);
}
const key = env.PAYSTACK_SECRET_KEY;

const db = createClient<Database>(
  env.SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);

type Existing = { business_name: string; subaccount_code: string };

/** The subaccounts this Paystack test account already has, by name. */
async function existing(): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  for (let page = 1; page < 20; page += 1) {
    const res = await fetch(
      `${env.PAYSTACK_API_BASE}/subaccount?perPage=100&page=${page}`,
      { headers: { Authorization: `Bearer ${key}` } },
    );
    if (!res.ok)
      throw new Error(`Paystack answered ${res.status} listing subaccounts`);
    const body = (await res.json()) as { data?: Existing[] };
    const rows = body.data ?? [];
    for (const row of rows) found.set(row.business_name, row.subaccount_code);
    if (rows.length < 100) break;
  }
  return found;
}

const { data: settings, error } = await db
  .from("school_payment_settings")
  .select("school_id, paystack_subaccount_code, schools(name)");
if (error) throw error;
const todo = (settings ?? []).filter((s) =>
  MADE_UP.test(s.paystack_subaccount_code ?? ""),
);
if (todo.length === 0) {
  console.log("Every school already has a real Paystack subaccount.");
  process.exit(0);
}

const banks = await listKenyanBanks(key);
const bank = banks[0];
if (!bank) throw new Error("Paystack listed no Kenyan banks for this key.");
const made = await existing();

let failed = 0;
for (const row of todo) {
  const name = `DriveRush local: ${row.schools?.name ?? row.school_id}`;
  let code = made.get(name);
  try {
    code ??= (
      await createSubaccount(key, {
        businessName: name,
        bankCode: bank.code,
        accountNumber: TEST_ACCOUNT,
      })
    ).subaccount_code;
  } catch (cause) {
    failed += 1;
    console.error(
      `${name}: Paystack refused (${cause instanceof Error ? cause.message : cause}).`,
    );
    continue;
  }
  const { error: saved } = await db
    .from("school_payment_settings")
    .update({ paystack_subaccount_code: code })
    .eq("school_id", row.school_id);
  if (saved) throw saved;
  console.log(`${name}: ${code}`);
}
if (failed) process.exit(1);
