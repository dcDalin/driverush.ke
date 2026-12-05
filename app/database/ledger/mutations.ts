/**
 * The ledger's few hand-made changes, DriveRush su only (the database
 * checks private.is_su): an adjusting entry, a reversal, closing and
 * reopening a month. Everything else posts itself from the money events.
 * Each returns a Result whose error is a sentence for a toast.
 */
import { toResult } from "../result";
import type { Json, TypedSupabaseClient } from "../types";

type Client = TypedSupabaseClient;

export type AdjustmentLine = { code: string; debit?: number; credit?: number };

export async function postAdjustment(
  supabase: Client,
  input: {
    bookId: string;
    date: string;
    memo: string;
    lines: AdjustmentLine[];
  },
) {
  return toResult(
    await supabase.rpc("admin_post_adjustment", {
      p_book_id: input.bookId,
      p_entry_date: input.date,
      p_memo: input.memo,
      p_lines: input.lines as unknown as Json,
    }),
  );
}

export async function reverseEntry(
  supabase: Client,
  entryId: string,
  memo: string,
) {
  return toResult(
    await supabase.rpc("admin_reverse_entry", {
      p_entry_id: entryId,
      p_memo: memo,
    }),
  );
}

export async function closePeriod(
  supabase: Client,
  month: string,
  reason: string,
) {
  return toResult(
    await supabase.rpc("admin_close_period", {
      p_month: month,
      p_reason: reason,
    }),
  );
}

/**
 * Paystack's reference for a refund, asked of the database
 * (`admin_refund_reference`): su only (read live, not from the session),
 * a settled payment of DriveRush's own pass only.
 */
export async function refundReference(supabase: Client, paymentId: string) {
  return toResult(
    await supabase.rpc("admin_refund_reference", { p_payment_id: paymentId }),
  );
}

export async function reopenPeriod(
  supabase: Client,
  month: string,
  reason: string,
) {
  return toResult(
    await supabase.rpc("admin_reopen_period", {
      p_month: month,
      p_reason: reason,
    }),
  );
}
