/**
 * How often a school's bank may change (owner, 2026-12-19;
 * `supabase/schemas/billing/functions/bank_rules.sql`): every bank is a new
 * Paystack subaccount that DriveRush staff check by phone and verify on
 * Paystack's dashboard, so a live bank stays 30 days, at most 3 are sent in
 * 30 days, and staff may allow an early change for 7 days. The numbers
 * mirror `private.bank_rules()` (parity test `test/db/bank-rules.test.ts`);
 * the database decides, these only say it.
 */
export const BANK_RULES = {
  keepDays: 30,
  maxSends: 3,
  windowDays: 30,
  allowDays: 7,
} as const;

/** "19 January 2027", in Nairobi. */
export function daySaidAt(iso: string): string {
  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(iso));
}

export type BankHold = {
  /** Why a new bank cannot be sent now. */
  title: string;
  body: string;
};

/**
 * Why the owner cannot send a different bank now, in plain words, or null
 * when they can. Staff read the same, about the school.
 */
export function bankHold(
  // The generated types say every column is set; most are null by design.
  rules: { blocked: string | null; next_send_at: string | null } | null,
  who: "owner" | "staff" = "owner",
): BankHold | null {
  if (!rules?.blocked) return null;
  const when = rules.next_send_at ? daySaidAt(rules.next_send_at) : null;
  const from = when ? ` from ${when}` : " later";
  if (rules.blocked === "bank_too_soon") {
    return who === "owner"
      ? {
          title: `You can change your bank${from}`,
          body: `A bank stays at least ${BANK_RULES.keepDays} days once it is live: each new one is checked by DriveRush and Paystack before money goes to it. If it cannot wait (a closed account, a mistake), call DriveRush.`,
        }
      : {
          title: `Its bank can change${from}`,
          body: `It went live less than ${BANK_RULES.keepDays} days ago. Allow an early change if the owner needs one now.`,
        };
  }
  return who === "owner"
    ? {
        title: `You can send another bank${from}`,
        body: `That is ${BANK_RULES.maxSends} banks sent in ${BANK_RULES.windowDays} days. If it cannot wait, call DriveRush.`,
      }
    : {
        title: `It can send another bank${from}`,
        body: `It sent ${BANK_RULES.maxSends} banks in ${BANK_RULES.windowDays} days. Allow an early change if the owner needs one now.`,
      };
}

/** "2 of 3 sends left this month", for under the bank form. */
export function sendsLeftSaid(
  rules: { sends_left: number; max_sends: number } | null,
): string | null {
  if (!rules) return null;
  const left = rules.sends_left;
  return `${left} of ${rules.max_sends} bank ${rules.max_sends === 1 ? "send" : "sends"} left in ${BANK_RULES.windowDays} days`;
}
