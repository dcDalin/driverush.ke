/**
 * What the console's Payments tab says of a school's bank rules (owner,
 * 2026-12-19; `lib/payments/bank-rules.ts`): an early change staff allowed,
 * else why a new bank would be refused now (with "Allow an early bank
 * change"), and always how many banks it sent in 30 days and since when its
 * bank is live. The database decides; this only says it.
 */
import type { BankHold } from "~/lib/payments/bank-rules";
import { BANK_RULES, bankHold, daySaidAt } from "~/lib/payments/bank-rules";

export type BankRulesRead = {
  bank_live_since: string | null;
  sends_in_window: number | null;
  max_sends: number | null;
  allowed_until: string | null;
  blocked: string | null;
  next_send_at: string | null;
};

export type BankRulesSaid = {
  /** "Allowed until 26 December 2026": an early change staff allowed. */
  allowed: string | null;
  /** Why a new bank is refused now, when no early change is allowed. */
  hold: BankHold | null;
  /** "1 of 3". */
  sends: string;
  /** "18 December 2026", when known. */
  liveSince: string | null;
};

export function bankRulesSaid(rules: BankRulesRead): BankRulesSaid {
  const allowed = rules.allowed_until
    ? `Allowed until ${daySaidAt(rules.allowed_until)}`
    : null;
  return {
    allowed,
    hold: allowed ? null : bankHold(rules, "staff"),
    sends: `${rules.sends_in_window ?? 0} of ${rules.max_sends ?? BANK_RULES.maxSends}`,
    liveSince: rules.bank_live_since ? daySaidAt(rules.bank_live_since) : null,
  };
}
