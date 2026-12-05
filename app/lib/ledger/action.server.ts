/**
 * The console's ledger changes, DriveRush su only (checked by
 * `consoleAction` first and by the database again): an adjusting entry, a
 * reversal, closing and reopening a month, and asking Paystack to refund
 * one of DriveRush's own passes. Everything else in the books posts itself.
 */
import {
  closePeriod,
  postAdjustment,
  refundReference,
  reopenPeriod,
  reverseEntry,
} from "~/database/ledger/mutations";
import { fail, type Result } from "~/database/result";
import type { SignedIn } from "~/lib/auth/require.server";
import { formFields } from "~/lib/forms/form-intent";
import { dataWithError, dataWithSuccess } from "~/lib/forms/toast.server";
import { validateForm } from "~/lib/forms/validate-form.server";
import { getPaystackEnv } from "~/lib/payments/env.server";
import { createRefund, PaystackError } from "~/lib/payments/paystack.server";
import {
  AdjustmentSchema,
  PeriodSchema,
  RefundSchema,
  ReverseEntrySchema,
} from "~/schemas/ledger";

export async function ledgerAction(
  { supabase, headers }: SignedIn,
  formData: FormData,
  intent: string,
) {
  const reply = (result: Result<unknown>, message: string) =>
    result.error
      ? dataWithError({ ok: false as const }, result.error, {
          status: 400,
          headers,
        })
      : dataWithSuccess({ ok: true as const }, message, { headers });
  const invalid = (errors: unknown) =>
    dataWithError(
      { ok: false as const, errors },
      "Check the highlighted fields.",
      {
        status: 400,
        headers,
      },
    );

  if (intent === "post-adjustment") {
    const { errors, data: v } = await validateForm(formData, AdjustmentSchema);
    if (errors || !v) return invalid(errors);
    return reply(
      await postAdjustment(supabase, {
        bookId: v.bookId,
        date: v.date,
        memo: v.memo,
        lines: [
          { code: v.debitCode, debit: Number(v.amount) },
          { code: v.creditCode, credit: Number(v.amount) },
        ],
      }),
      "Adjusting entry posted.",
    );
  }
  if (intent === "reverse-entry") {
    const { errors, data: v } = await validateForm(
      formData,
      ReverseEntrySchema,
    );
    if (errors || !v) return invalid(errors);
    return reply(
      await reverseEntry(supabase, v.entryId, v.memo),
      "Entry reversed today.",
    );
  }
  if (intent === "close-period" || intent === "reopen-period") {
    const { errors, data: v } = await validateForm(formData, PeriodSchema);
    if (errors || !v) return invalid(errors);
    return v.intent === "close-period"
      ? reply(await closePeriod(supabase, v.month, v.reason), "Month closed.")
      : reply(
          await reopenPeriod(supabase, v.month, v.reason),
          "Month reopened.",
        );
  }

  // refund-payment: an inline action (a ConfirmModal's fields).
  const parsed = RefundSchema.safeParse(formFields(formData));
  if (!parsed.success)
    return reply(fail("Something is missing. Reload and try again."), "");
  // The database says whether this is su's to refund, and gives Paystack's
  // reference only then (su read live; DriveRush's own pass only).
  const reference = await refundReference(supabase, parsed.data.paymentId);
  if (reference.error !== null || !reference.data) {
    return reply(
      fail(reference.error ?? "Only a settled payment can be refunded."),
      "",
    );
  }
  try {
    await createRefund(getPaystackEnv().secretKey, reference.data);
  } catch (error) {
    return reply(
      fail(
        error instanceof PaystackError
          ? `Paystack said: ${error.message}`
          : "Paystack did not answer. Try again.",
      ),
      "",
    );
  }
  return reply(
    { data: null, error: null },
    "Refund asked of Paystack. The pass ends and the books post it once Paystack confirms.",
  );
}
