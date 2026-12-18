/**
 * `/api/school-bank-status?schoolId=&which=live|pending`: staff read what
 * Paystack holds for a school's bank (owner, 2026-12-10): its bank, the
 * last four digits, the account's name if Paystack has one, and whether
 * someone verified it on Paystack's dashboard, where its first payout
 * waits. For the console's bank card and its approve modal
 * (`PaystackBankState`); a side read from Paystack, never the page's frame.
 */
import { data } from "react-router";

import {
  getSchoolBankStatus,
  type SchoolBankStatus,
} from "~/database/billing/paystack-changes";
import { requireStaff } from "~/lib/auth/require.server";
import { PRIVATE_NO_STORE } from "~/lib/http-cache";
import { BankStatusQuerySchema } from "~/schemas/billing";

import type { Route } from "./+types/school-bank-status";

export type BankStatusAnswer =
  { ok: true; status: SchoolBankStatus } | { ok: false; message: string };

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireStaff(request);
  headers.set("Cache-Control", PRIVATE_NO_STORE);
  const query = BankStatusQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );
  if (!query.success) {
    return data<BankStatusAnswer>(
      { ok: false, message: "Which school?" },
      { status: 400, headers },
    );
  }
  const read = await getSchoolBankStatus(supabase, query.data);
  return data<BankStatusAnswer>(
    read.error === null
      ? { ok: true, status: read.data }
      : { ok: false, message: read.error },
    { headers },
  );
}
