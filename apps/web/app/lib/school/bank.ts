/**
 * A school's bank rules as the dashboard reads them (owner, 2026-12-19;
 * `supabase/schemas/billing/functions/bank_rules.sql`): a live bank stays
 * 30 days, at most 3 are sent in 30 days, and DriveRush may allow an early
 * change. The database decides; the words are `bankHold` and
 * `sendsLeftSaid` (`~/lib/payments/bank-rules`), the early change's here.
 */
import type { SchoolBankRules } from "~/database/billing/school";
import { daySaidAt } from "~/lib/payments/bank-rules";

/**
 * `school_bank_rules`'s row as it comes: the generated type says every
 * column is set, but the dates and the reason are null when nothing
 * applies.
 */
export type BankRules = {
  [K in keyof SchoolBankRules]: K extends
    "sends_in_window" | "sends_left" | "max_sends" | "keep_days"
    ? number
    : SchoolBankRules[K] | null;
};

/** "DriveRush allowed you to send a different bank until 26 December 2026." */
export function allowedSaid(
  rules: Pick<BankRules, "allowed_until"> | null,
  now: Date = new Date(),
): string | null {
  if (!rules?.allowed_until) return null;
  if (new Date(rules.allowed_until).getTime() <= now.getTime()) return null;
  return `DriveRush allowed you to send a different bank until ${daySaidAt(rules.allowed_until)}.`;
}
