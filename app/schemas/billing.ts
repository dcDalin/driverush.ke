/**
 * The pass forms: a learner paying (alone, through their school, or for 30
 * more days), a school owner setting their price, staff turning on a
 * school's payments and setting its deal, and the owner reading the deal.
 * The database checks every rule again.
 */
import { z } from "zod";

import { IdSchema, OptionalDaySchema } from "./fields";

/** HELTZ-style: what a school hands its learners. */
export const SchoolCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,12}$/, "3 to 12 letters or numbers, like HELTZ.");

/**
 * What a learner types in the school search on /pass (owner, 2026-12-05):
 * part of a school's name or code. Under 2 letters finds nothing.
 */
export const PassSchoolQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .catch("")
    .transform((q) => q.slice(0, 60)),
});

/** A level to come back to after paying (`?level=` on /pass). */
const ReturnLevelSchema = z
  .string()
  .regex(/^[a-z0-9-]{1,60}$/)
  .optional()
  .or(z.literal("").transform(() => undefined));

export const BuyPassSchema = z.discriminatedUnion("plan", [
  z.object({
    intent: z.literal("buy"),
    plan: z.literal("learner_pass"),
    level: ReturnLevelSchema,
  }),
  z.object({
    intent: z.literal("buy"),
    plan: z.literal("learner_extension"),
    level: ReturnLevelSchema,
  }),
  z.object({
    intent: z.literal("buy"),
    plan: z.literal("school_pass"),
    /** The learner's invite or enrolment (its school); or a typed code. */
    linkId: z.union([z.literal(""), IdSchema]).default(""),
    schoolCode: z.union([z.literal(""), SchoolCodeSchema]).default(""),
    /**
     * Optional (owner, 2026-12-05). Empty: the branch the school added them
     * to, else the school's first branch (the school sees it was assigned).
     */
    branchId: z.union([z.literal(""), IdSchema]).default(""),
    level: ReturnLevelSchema,
  }),
]);
export type BuyPassSchemaTypes = z.infer<typeof BuyPassSchema>;

/**
 * The school's price: any whole number of shillings at or above the minimum
 * (DriveRush's share plus a little for the school), which the database holds
 * and checks; no ceiling (owner, 2026-11-26).
 */
export const SetPassPriceSchema = z.object({
  intent: z.literal("set-pass-price"),
  priceKes: z.coerce
    .number({ message: "Type a price in shillings." })
    .int("Whole shillings, like 700.")
    .min(1, "Type a price in shillings.")
    .max(1_000_000, "That is more than a pass can cost."),
});
export type SetPassPriceSchemaTypes = z.infer<typeof SetPassPriceSchema>;

/** A Kenyan bank account, as the school's bank letter gives it. */
const bankFields = {
  bankCode: z.string().trim().min(1, "Pick the bank."),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{6,20}$/, "Digits only, as on the bank letter."),
  accountName: z
    .string()
    .trim()
    .min(2, "The account's name, as the bank has it.")
    .max(100, "At most 100 characters."),
};

/** The owner sends their bank; DriveRush checks it before it is paid. */
export const RequestBankSchema = z.object({
  intent: z.literal("request-bank"),
  ...bankFields,
});
export type RequestBankSchemaTypes = z.infer<typeof RequestBankSchema>;

/** Staff set a bank they have checked with the school, live at once. */
export const SetUpPaymentsSchema = z.object({
  intent: z.literal("set-up-payments"),
  schoolId: IdSchema,
  code: SchoolCodeSchema,
  ...bankFields,
});
export type SetUpPaymentsSchemaTypes = z.infer<typeof SetUpPaymentsSchema>;

/** Staff change the code a school hands out. */
export const SetPassCodeSchema = z.object({
  intent: z.literal("set-pass-code"),
  schoolId: IdSchema,
  code: SchoolCodeSchema,
});
export type SetPassCodeSchemaTypes = z.infer<typeof SetPassCodeSchema>;

/** Staff approve the bank an owner sent, or turn it down with a reason. */
export const ReviewBankSchema = z
  .object({
    intent: z.literal("review-bank"),
    schoolId: IdSchema,
    decision: z.enum(["approve", "decline"]),
    note: z.string().trim().max(300, "At most 300 characters.").default(""),
  })
  .refine((v) => v.decision === "approve" || v.note.length >= 3, {
    message: "Say why, so the school can fix it.",
    path: ["note"],
  });
export type ReviewBankSchemaTypes = z.infer<typeof ReviewBankSchema>;

/** The console's payments list, from the address. */
export const PaymentFiltersSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  status: z
    .enum(["any", "pending", "succeeded", "failed", "refunded"])
    .catch("any"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

/**
 * DriveRush's share of each pass through a school (owner, 2026-12-03): KES
 * 50 to 800, the same range the database holds (school_deals).
 */
export const DEAL_SHARE_MIN = 50;
export const DEAL_SHARE_MAX = 800;

export const DealShareSchema = z.coerce
  .number({ message: "Type DriveRush's share in shillings." })
  .int("Whole shillings, like 300.")
  .min(DEAL_SHARE_MIN, `At least KES ${DEAL_SHARE_MIN}.`)
  .max(DEAL_SHARE_MAX, `At most KES ${DEAL_SHARE_MAX}.`);

/** A deal's term in months (6 by default). */
export const DealMonthsSchema = z.coerce
  .number({ message: "Type how many months." })
  .int("Whole months.")
  .min(1, "At least 1 month.")
  .max(24, "At most 24 months.");

/**
 * Staff change a school's deal: a new one, from today or a later day (never
 * backdated), with an optional note the school reads.
 */
export const SetDealSchema = z.object({
  intent: z.literal("set-deal"),
  schoolId: IdSchema,
  shareKes: DealShareSchema,
  months: DealMonthsSchema,
  /** Empty: today. */
  startsOn: OptionalDaySchema,
  note: z.string().trim().max(500, "At most 500 characters.").default(""),
});
export type SetDealSchemaTypes = z.infer<typeof SetDealSchema>;

/** The owner says they have read a deal (one tap). */
export const DealActionSchema = z.object({
  intent: z.literal("acknowledge-deal"),
  dealId: IdSchema,
});
