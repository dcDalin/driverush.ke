/**
 * The pass forms: a learner paying (alone for a month or three, or through
 * their school), a school owner setting their price, staff turning on a
 * school's payments and setting its deal, the owner reading the deal, and
 * the su's prices, offers and free time (owner, 2026-12-06), and the free
 * passes the su emails to testers (owner, 2026-12-18).
 * The database checks every rule again.
 */
import { z } from "zod";

import { EmailSchema, IdSchema, OptionalDaySchema } from "./fields";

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

/** What an owner types in the bank picker: part of the bank's name. */
export const BankQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .catch("")
    .transform((q) => q.slice(0, 60)),
});

/** Staff ask what Paystack holds for a school's live or waiting bank. */
/** `/api/school-subaccounts?schoolId=` (staff). */
export const SchoolQuerySchema = z.object({ schoolId: IdSchema });

export const BankStatusQuerySchema = z.object({
  schoolId: IdSchema,
  which: z.enum(["live", "pending"]),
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
    plan: z.literal("learner_pass_3m"),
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
 * The school's price: any whole number of shillings at or above the lowest
 * price every school shares (KES 100, owner 2026-12-06), which the database
 * holds and checks; no ceiling (owner, 2026-11-26).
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

/** An account number as typed or pasted, without its spaces and dashes. */
export const tidyAccountNumber = (raw: string) => raw.replace(/[\s-]/g, "");

/**
 * A Kenyan bank account, as the school's bank letter gives it. Paystack
 * names a Kenyan bank by its code alone (no branch) and cannot check the
 * number, so the number's own shape is all there is to check: 6 to 20
 * digits, the same for every bank (Paystack publishes no lengths).
 */
const bankFields = {
  bankCode: z.string().trim().min(1, "Pick the bank."),
  accountNumber: z
    .string()
    .transform(tidyAccountNumber)
    .pipe(
      z.string().regex(/^[0-9]{6,20}$/, "Digits only, as on the bank letter."),
    ),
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
 * DriveRush's cut of each pass through a school (owner, 2026-12-03; a
 * percentage of the school's price since 2026-12-06): 10% to 50%, the same
 * range the database holds (school_deals). 40% for a new school unless the
 * su changed the default (owner, 2026-12-10).
 */
export const DEAL_PERCENT_MIN = 10;
export const DEAL_PERCENT_MAX = 50;
export const DEAL_PERCENT_DEFAULT = 40;
/** The lowest price any school may set, unless the su changed it. */
export const SCHOOL_MIN_PRICE_KES = 100;

export const DealPercentSchema = z.coerce
  .number({ message: "Type DriveRush's cut as a percentage." })
  .int("A whole percentage, like 40.")
  .min(DEAL_PERCENT_MIN, `At least ${DEAL_PERCENT_MIN}%.`)
  .max(DEAL_PERCENT_MAX, `At most ${DEAL_PERCENT_MAX}%.`);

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
  percent: DealPercentSchema,
  months: DealMonthsSchema,
  /** Empty: today. */
  startsOn: OptionalDaySchema,
  note: z.string().trim().max(500, "At most 500 characters.").default(""),
});
export type SetDealSchemaTypes = z.infer<typeof SetDealSchema>;

/** The owner accepts a deal (one tap; owner, 2026-12-11). */
export const DealActionSchema = z.object({
  intent: z.literal("acknowledge-deal"),
  dealId: IdSchema,
});

/** The owner takes back the bank still waiting for DriveRush's check. */
export const WithdrawBankSchema = z.object({
  intent: z.literal("withdraw-bank"),
});

/**
 * Staff allow a school an early bank change, for 7 days (owner,
 * 2026-12-19: a live bank otherwise stays 30 days, 3 sends in 30), with a
 * reason the owner reads and the activity keeps.
 */
export const AllowBankChangeSchema = z.object({
  intent: z.literal("allow-bank-change"),
  schoolId: IdSchema,
  note: z
    .string()
    .trim()
    .min(1, "Say why, in a few words.")
    .max(300, "At most 300 characters."),
});
export type AllowBankChangeSchemaTypes = z.infer<typeof AllowBankChangeSchema>;

// ── Prices the su runs (owner, 2026-12-06) ──────────────────────────────

/** DriveRush's own passes: the plans the su prices and runs offers on. */
export const OwnPassCodeSchema = z.enum(["learner_pass", "learner_pass_3m"]);

const KesSchema = (what: string, max: number) =>
  z.coerce
    .number({ message: `Type ${what} in shillings.` })
    .int("Whole shillings.")
    .min(1, "At least KES 1.")
    .max(max, `At most KES ${max.toLocaleString("en-KE")}.`);

/** The su sets an own pass's list price. */
export const SetPlanPriceSchema = z.object({
  intent: z.literal("set-plan-price"),
  code: OwnPassCodeSchema,
  priceKes: KesSchema("the price", 100_000),
});
export type SetPlanPriceSchemaTypes = z.infer<typeof SetPlanPriceSchema>;

/** The su sets the school pass's terms (the database checks the ranges again). */
export const SetSchoolPassTermsSchema = z
  .object({
    intent: z.literal("set-school-pass-terms"),
    selfEnrolFeeKes: z.coerce
      .number({ message: "Type the fee in shillings." })
      .int("Whole shillings.")
      .min(0, "0 or more.")
      .max(5000, "At most KES 5,000."),
    selfEnrolCoverKes: z.coerce
      .number({ message: "Type the cover in shillings." })
      .int("Whole shillings.")
      .min(0, "0 or more."),
    defaultPercent: DealPercentSchema,
    minSchoolPriceKes: z.coerce
      .number({ message: "Type the lowest price in shillings." })
      .int("Whole shillings.")
      .min(50, "At least KES 50.")
      .max(5000, "At most KES 5,000."),
    dealMonths: DealMonthsSchema,
  })
  .refine((v) => v.selfEnrolCoverKes <= v.selfEnrolFeeKes, {
    path: ["selfEnrolCoverKes"],
    message: "Never more than the fee itself.",
  });
export type SetSchoolPassTermsSchemaTypes = z.infer<
  typeof SetSchoolPassTermsSchema
>;

/**
 * The su runs a price offer on an own pass: from a day (today when empty)
 * to a last day (until stopped when empty), Kenyan days.
 */
export const CreatePriceOfferSchema = z
  .object({
    intent: z.literal("create-price-offer"),
    code: OwnPassCodeSchema,
    priceKes: KesSchema("the offer's price", 100_000),
    label: z
      .string()
      .trim()
      .min(2, "Give it a short name, like Launch month.")
      .max(40, "At most 40 letters."),
    startsOn: OptionalDaySchema,
    lastDay: OptionalDaySchema,
  })
  .refine((v) => !v.lastDay || !v.startsOn || v.lastDay >= v.startsOn, {
    path: ["lastDay"],
    message: "The last day is on or after the first.",
  });
export type CreatePriceOfferSchemaTypes = z.infer<
  typeof CreatePriceOfferSchema
>;

/** The su gives a learner free time, saying why. */
export const GrantTimeSchema = z
  .object({
    intent: z.literal("grant-time"),
    userId: IdSchema,
    months: z.coerce
      .number({ message: "Type a number of months." })
      .int("Whole months.")
      .min(0, "0 or more.")
      .max(12, "At most 12 months."),
    days: z.coerce
      .number({ message: "Type a number of days." })
      .int("Whole days.")
      .min(0, "0 or more.")
      .max(90, "At most 90 days."),
    note: z
      .string()
      .trim()
      .min(2, "Say why, in a few words.")
      .max(200, "At most 200 characters."),
  })
  .refine((v) => v.months + v.days > 0, {
    path: ["days"],
    message: "Give at least a day.",
  });
export type GrantTimeSchemaTypes = z.infer<typeof GrantTimeSchema>;

/** The su stops a price offer now (a confirm modal). */
export const StopPriceOfferSchema = z.object({
  intent: z.literal("stop-price-offer"),
  offerId: IdSchema,
});

/**
 * The su emails one person a free pass (owner, 2026-12-18): their email,
 * their name to greet them (optional), how many months (3 unless said) and
 * why.
 */
export const SendFreePassSchema = z.object({
  intent: z.literal("send-free-pass"),
  email: EmailSchema,
  fullName: z
    .string()
    .trim()
    .max(80, "At most 80 characters.")
    .optional()
    .transform((v) => v || null),
  months: z.coerce
    .number({ message: "Type a number of months." })
    .int("Whole months.")
    .min(1, "At least 1 month.")
    .max(12, "At most 12 months."),
  note: z
    .string()
    .trim()
    .min(2, "Say who it is for, in a few words.")
    .max(200, "At most 200 characters."),
});
export type SendFreePassSchemaTypes = z.infer<typeof SendFreePassSchema>;

/** The su sends a waiting free pass again (one tap) or withdraws it. */
export const FreePassIntentSchema = z.object({
  intent: z.enum(["resend-free-pass", "withdraw-free-pass"]),
  inviteId: IdSchema,
});

/** The person it is for starts their free months (`/free-pass/:inviteId`). */
export const AcceptFreePassSchema = z.object({
  intent: z.literal("accept-free-pass"),
});
