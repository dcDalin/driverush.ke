/**
 * How database functions report. Reads throw (a loader's error reaches the
 * route's ErrorBoundary). Writes return a `Result`, whose error is a plain
 * sentence an action can put in a toast, so a refused change never crashes
 * the page.
 */
export type Result<T> =
  { data: T; error: null } | { data: null; error: string };

export type DbError = { code?: string; message: string };

/** The plain sentence for a refusal the database raised. */
const REASONS: Record<string, string> = {
  forbidden: "You cannot do that here.",
  admin_limit: "This school already has 50 admins. Remove one first.",
  already_owner: "That email is the school's owner already.",
  invalid_branches: "Pick at least one branch of this school.",
  school_inactive: "This school is not active, so it cannot add students.",
  branch_inactive: "That branch is closed.",
  not_pending: "That has already been answered or started.",
  not_active: "That student is no longer with the school.",
  not_open: "That link is no longer open.",
  not_found: "We could not find that.",
  invalid_status: "A live school cannot go back to being set up.",
  hand_over_first:
    "A school being set up goes live by being handed over to its owner (Hand over), not by its status.",
  not_admin: "That person is not an admin of this school.",
  cannot_revoke_user: "Everyone keeps the user role.",
  cannot_revoke_own_su: "You cannot remove your own su role.",
  // Passes (billing/functions/passes.sql, school_passes.sql).
  email_unconfirmed: "Confirm your email first, then pay.",
  unknown_plan: "That pass is not on sale.",
  pass_running:
    "Your pass on this progress is still running. You can renew it once it ends.",
  bad_invite: "That invite is no longer open. Ask the school to send it again.",
  payment_required:
    "Join this school by getting your pass through it, from the Join button.",
  bad_code:
    "That school code does not take payments. Check it with your school.",
  branch_required: "Pick your branch.",
  price_below_min:
    "This school's price is below the lowest a school may charge. Tell your school.",
  price_out_of_range: "That price is below the minimum shown under the box.",
  payments_not_set_up:
    "Add your bank first: your price is saved with your payment details.",
  nothing_to_review: "There is no bank waiting for review.",
  // A school's deal (billing/functions/school_deals.sql).
  percent_out_of_range: "DriveRush's cut is 10% to 50% of the price.",
  bad_term: "A deal runs 1 to 24 months.",
  deal_backdated:
    "A deal starts today or later (within a year), never in the past.",
  deal_immutable: "A deal is never changed. Set a new one instead.",
  // Live classes, the live deal (live/functions/live_deal.sql).
  live_already_off: "Live classes are already off.",
  live_locked:
    "Live classes stay on for 7 days after they start. The Live classes page says from when you can switch them off.",
  live_percent_out_of_range:
    "That live percentage is outside the range DriveRush allows. Check the hint.",
  live_unchanged: "Live classes are already on at that percentage.",
  live_over_ceiling:
    "The deal and live classes together would pass DriveRush's ceiling. Lower one of them first.",
  school_in_setup:
    "This school is still being set up. Hand it over to its owner first.",
  bad_live_settings: "One of those numbers is out of range: check the hints.",
  // Settling (the payment flow, never shown to a learner as such).
  amount_mismatch: "Paystack's amount is not this payment's amount.",
  refunded: "That payment was refunded.",
  no_payer: "That payment has no payer.",
  no_branch: "That payment has no branch.",
  not_settled: "That payment was never settled.",
  // Prices the su runs (billing/functions/pricing.sql).
  bad_price:
    "A price is a whole number of shillings, below the list price for an offer.",
  bad_label: "Give the offer a short name (2 to 40 letters).",
  bad_window: "The offer must end after it starts.",
  offer_overlaps:
    "Another offer on this pass runs then. Stop it, or pick other dates.",
  bad_terms: "One of those numbers is out of range: check the hints.",
  bad_length: "Give at least one day, at most 12 months and 90 days.",
  bad_note: "Say why, in a few words.",
  // Free passes the su emails (billing/functions/free_passes.sql).
  bad_email: "That is not an email address.",
  bad_full_name: "A name is at most 80 characters.",
  already_invited:
    "That email already has a free pass waiting. Send it again from the list instead.",
  audit_immutable: "The audit trail is never changed.",
  // Joining by yourself (billing/functions/self_enrolment.sql).
  not_self_joined:
    "Only a student who joined by themselves can be enrolled as yours, once.",
  // Invites (students/functions/invite_resend.sql).
  resend_too_soon:
    "It was sent a few minutes ago. Wait 10 minutes before sending it again.",
  resend_limit:
    "It has been sent 5 times. Withdraw it, then add them again if you still need to.",
  already_linked: "That student has already joined your school.",
  payments_not_ready:
    "You can add students once DriveRush has approved your bank. Send it on the Passes page.",
  // The school's deal needs the owner's yes (owner, 2026-12-11).
  deal_not_accepted:
    "Accept your agreement with DriveRush first (Passes > Read the agreement). Until the owner does, you cannot add students.",
  school_not_taking_students:
    "This school is not taking new students right now. Ask the school, or try again later.",
  too_many_emails: "At most 200 at a time.",
  no_emails: "Paste at least one email.",
  // The ledger (ledger/functions).
  ledger_unbalanced:
    "The debits and credits must be equal, on two lines or more.",
  period_closed:
    "That month is closed. Date it in an open month, or reopen the month first.",
  reason_required: "Say why, in a few words: the books keep it.",
  future_date: "An entry cannot be dated in the future.",
  unknown_account: "One of those account codes is not in this book.",
  bad_line: "Each line is a debit or a credit, never both or negative.",
  cannot_reverse_reversal:
    "A reversal is not reversed: post a new entry instead.",
  month_not_over: "Only a month that is over can be closed.",
  not_closed: "That month is not closed.",
  // An older Paystack business's payout, recorded by hand (owner, 2026-12-15).
  not_an_older_business:
    "Only a payout of an earlier Paystack business is recorded by hand; the current one's are imported.",
  invalid_payout: "Paystack's payout number is its digits only.",
  payments_required: "Paste the payments it paid out (their dr_ references).",
  unknown_payment:
    "One of those references is not a payment of the earlier business (or not this school's).",
  already_recorded: "That payout is already in the books.",
  not_refundable: "Only a settled payment can be refunded.",
  school_pass_not_refunded:
    "A pass bought through a school is not refunded by DriveRush.",
  ledger_immutable: "Ledger entries are never changed. Reverse it instead.",
  invite_expired: "That invite has expired. Ask the school to send it again.",
  // Limits (_private/limits.sql, the pen test 2026-11-28).
  invite_limit:
    "That is 500 new students today, the most one school can invite in a day. Add the rest tomorrow.",
  too_many_tries:
    "That is a lot of payments started in an hour. Wait a while, then try again.",
  // How often a bank may change (owner, 2026-12-19; billing/functions/bank_rules.sql).
  bank_limit:
    "That is 3 banks sent in 30 days. The Passes page says when you can send another; call DriveRush if it cannot wait.",
  bank_too_soon:
    "Your bank went live less than 30 days ago. The Passes page says when you can change it; call DriveRush if it cannot wait.",
  nothing_to_allow:
    "This school has never sent a bank, so nothing holds a new one back.",
  unknown_bank:
    "Pick your bank from the list. If it is not there, call DriveRush.",
  // Promotions (promos/functions/promos.sql).
  livery_cap:
    "5 exclusive liveries are live then already. Switch one off or archive it first.",
  promo_incomplete:
    "It needs its pictures first: a livery its car wrap, an ad a place ticked with its picture.",
  promo_was_live:
    "It has been on, so it stays in the records. Archive it instead.",
  not_school_advertiser: "Only a school's own promotion can wear its livery.",
  advertiser_archived:
    "Its advertiser is archived. Restore the advertiser first.",
  promo_fixed:
    "A promotion keeps its kind and advertiser. Make a new one instead.",
  // Leaderboards (leaderboards/functions/leaderboards.sql).
  // Profiles (profiles/functions/profile_api.sql, owner 2026-12-04).
  invalid_name:
    "Use 2 to 80 characters with a letter, and no email, link or phone number.",
  invalid_username:
    "Use 3 to 20 letters, numbers or _, with at least one letter.",
  reserved_username: "That username is kept for DriveRush. Pick another.",
  username_taken: "That username is taken. Pick another.",
  already_onboarded: "Your profile is already set up.",
  not_onboarded: "Finish setting up your profile first.",
  missing_field: "Fill in your name and username.",
  bad_board: "That leaderboard does not exist.",
  // Spend and targets (economics/functions/economics_costs.sql).
  bad_name: "Give it a name of 2 to 60 letters.",
  bad_category: "Pick what the spend is for and whose it is.",
  channel_not_allowed:
    "A channel goes only on acquisition spend for learners or shared.",
  name_taken: "There is already a category with that name.",
  bad_range: "The last day must be on or after the first, within a year.",
  bad_amount: "Give an amount from KES 1 to KES 100,000,000.",
  too_long: "The campaign or the note is too long.",
  category_archived: "That category is archived. Restore it first.",
  bad_target:
    "Those numbers do not fit: the red line is past the target, and the band's low edge is under it.",
  bad_filter: "One of the filters is not one the page knows.",
  // Learner invites (referrals/functions/referrals.sql).
  invite_unknown:
    "That invite link is not right. Ask your friend for it again.",
  invite_self: "That is your own invite link. Send it to a friend instead.",
  invite_already: "A friend's invite is already on your account.",
  invite_too_late:
    "Invites count only on a new account, within a day of signing up.",
};

export function reasonFor(error: DbError): string {
  const known = REASONS[error.message];
  if (known) return known;
  if (error.code === "42501") return REASONS.forbidden!;
  if (error.code === "23505") return "That already exists.";
  if (error.code === "23514") return "Check the details and try again.";
  return "Something went wrong. Try again.";
}

export function ok<T>(data: T): Result<T> {
  return { data, error: null };
}

export function fail<T = never>(error: string): Result<T> {
  return { data: null, error };
}

/** A Supabase response as a Result (a void function's `null` data is success). */
export function toResult<T>(response: {
  data: T | null;
  error: DbError | null;
}): Result<T | null> {
  if (response.error) return fail(reasonFor(response.error));
  return ok(response.data);
}

/** For reads: the data, or throw the error for the ErrorBoundary. */
export function orThrow<R extends { data: unknown; error: DbError | null }>(
  response: R,
): Exclude<R, { error: DbError }>["data"] {
  if (response.error) throw response.error;
  return response.data as Exclude<R, { error: DbError }>["data"];
}
