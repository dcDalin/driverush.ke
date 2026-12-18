/**
 * `/api/school-subaccounts?schoolId=`: staff read every Paystack subaccount
 * made for a school, from DriveRush's own record (owner, 2026-12-11): what
 * each should be and what Paystack held at the last check. For the
 * console's Payments tab (`PaystackSubaccounts`); the database's word, so
 * no call reaches Paystack.
 */
import { data } from "react-router";

import {
  listSchoolSubaccounts,
  type SchoolSubaccount,
} from "~/database/billing/school";
import { requireStaff } from "~/lib/auth/require.server";
import { PRIVATE_NO_STORE } from "~/lib/http-cache";
import { SchoolQuerySchema } from "~/schemas/billing";

import type { Route } from "./+types/school-subaccounts";

export type SubaccountsAnswer =
  { ok: true; rows: SchoolSubaccount[] } | { ok: false; message: string };

export async function loader({ request, url }: Route.LoaderArgs) {
  const { supabase, headers } = await requireStaff(request);
  headers.set("Cache-Control", PRIVATE_NO_STORE);
  const query = SchoolQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );
  if (!query.success) {
    return data<SubaccountsAnswer>(
      { ok: false, message: "Which school?" },
      { status: 400, headers },
    );
  }
  return data<SubaccountsAnswer>(
    {
      ok: true,
      rows: await listSchoolSubaccounts(supabase, query.data.schoolId),
    },
    { headers },
  );
}
