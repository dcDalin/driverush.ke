/**
 * The ledger's forms (DriveRush su, the console's Finance tabs): an
 * adjusting entry, a reversal, closing and reopening a month, and a refund
 * of DriveRush's own pass.
 */
import { z } from "zod";

import { IdSchema } from "./fields";

const Reason = z
  .string()
  .trim()
  .min(5, "Say why, in a few words: the books keep it.")
  .max(300, "At most 300 characters.");

const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day.");
const Month = z.string().regex(/^\d{4}-\d{2}-01$/, "Pick a month.");

const Code = z.string().regex(/^\d{4}$/, "Pick an account.");
const Kes = z
  .string()
  .trim()
  .default("")
  .refine((v) => v === "" || /^\d{1,10}(\.\d{1,2})?$/.test(v), {
    message: "Shillings, up to 2 decimals.",
  });

export const AdjustmentSchema = z
  .object({
    intent: z.literal("post-adjustment"),
    bookId: IdSchema,
    date: Day,
    memo: Reason,
    debitCode: Code,
    creditCode: Code,
    amount: Kes.refine((v) => Number(v) > 0, { message: "More than 0." }),
  })
  .refine((v) => v.debitCode !== v.creditCode, {
    path: ["creditCode"],
    message: "Debit and credit go to two different accounts.",
  });
export type AdjustmentSchemaTypes = z.infer<typeof AdjustmentSchema>;

export const ReverseEntrySchema = z.object({
  intent: z.literal("reverse-entry"),
  entryId: IdSchema,
  memo: Reason,
});
export type ReverseEntrySchemaTypes = z.infer<typeof ReverseEntrySchema>;

export const PeriodSchema = z.object({
  intent: z.enum(["close-period", "reopen-period"]),
  month: Month,
  reason: Reason,
});
export type PeriodSchemaTypes = z.infer<typeof PeriodSchema>;

export const RefundSchema = z.object({
  intent: z.literal("refund-payment"),
  paymentId: IdSchema,
});

/** A payout of an older Paystack business, copied from its dashboard (owner, 2026-12-15). */
export const OlderPayoutSchema = z.object({
  intent: z.literal("record-older-payout"),
  /** A school's id, or "driverush" for DriveRush's own payout. */
  payee: z.string().trim().min(1, "Pick who it was paid to."),
  business: z
    .string()
    .trim()
    .regex(/^\d{3,20}$/, "Pick the business."),
  paystackId: z
    .string()
    .trim()
    .regex(/^\d{3,20}$/, "Paystack's payout number, digits only."),
  date: Day,
  amount: Kes.refine((v) => Number(v) > 0, { message: "More than 0." }),
  references: z
    .string()
    .trim()
    .min(3, "Paste the payments it paid out.")
    .max(4000, "At most 4,000 characters."),
});
export type OlderPayoutSchemaTypes = z.infer<typeof OlderPayoutSchema>;

/** The references pasted in, one per line or separated by commas or spaces. */
export function referencesOf(text: string) {
  return [...new Set(text.split(/[\s,;]+/).filter((r) => r.length > 0))];
}
