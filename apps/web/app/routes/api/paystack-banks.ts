/**
 * `/api/paystack-banks?q=`: Paystack's Kenyan banks whose name holds what
 * the owner typed, for the bank picker's fetcher (`BankFields`). With
 * nothing typed, every bank, so the picker opens with the list. Loaded
 * only when a bank form opens, never with the dashboard. Signed in only
 * (the table's RLS lets any account read it).
 */
import type {
  SearchableItem,
  SearchAnswer,
} from "@workspace/ui/components/ui/async-searchable-dropdown";
import { data } from "react-router";

import { searchPaystackBanks } from "~/database/billing/paystack-changes";
import { requireUser } from "~/lib/auth/require.server";
import { PRIVATE_NO_STORE } from "~/lib/http-cache";
import { BankQuerySchema } from "~/schemas/billing";

import type { Route } from "./+types/paystack-banks";

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireUser(request);
  headers.set("Cache-Control", PRIVATE_NO_STORE);
  const { q } = BankQuerySchema.parse(Object.fromEntries(url.searchParams));
  const banks = await searchPaystackBanks(supabase, q);
  const items: SearchableItem[] = banks.map((bank) => ({
    value: bank.code,
    label: bank.name,
  }));
  return data<SearchAnswer>({ q, items }, { headers });
}
