/**
 * A school owner's bank request, recorded with the service role after the
 * route has checked the owner and Paystack has made the subaccount (no client
 * may record a subaccount: `school_request_bank` is granted to the service
 * role only). It waits for DriveRush staff (`reviewBank`).
 */
import { fail, ok, reasonFor, type Result } from "../result";
import { getSupabaseServiceClient } from "../supabase/service.server";
import type { TypedSupabaseClient } from "../types";

/** Returns the earlier request it replaced (to switch off), or null. */
export async function requestSchoolBank(input: {
  schoolId: string;
  actorId: string;
  subaccountCode: string;
  bankLabel: string;
  accountName: string;
}): Promise<Result<string | null>> {
  const { data, error } = await getSupabaseServiceClient().rpc(
    "school_request_bank",
    {
      p_school_id: input.schoolId,
      p_actor: input.actorId,
      p_subaccount_code: input.subaccountCode,
      p_bank_label: input.bankLabel,
      p_account_name: input.accountName,
    },
  );
  if (error) return fail(reasonFor(error));
  return ok(data ?? null);
}

/**
 * Whether a bank this school sent in the last hour still waits for
 * DriveRush's check (read as the owner; row level security lets them).
 */
export async function bankWaiting(
  supabase: TypedSupabaseClient,
  schoolId: string,
): Promise<boolean> {
  const { data } = await supabase
    .from("school_payment_settings")
    .select("pending_subaccount_code, requested_at")
    .eq("school_id", schoolId)
    .maybeSingle();
  return Boolean(
    data?.pending_subaccount_code &&
    data.requested_at &&
    Date.parse(data.requested_at) > Date.now() - 60 * 60 * 1000,
  );
}
