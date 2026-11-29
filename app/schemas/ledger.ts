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
