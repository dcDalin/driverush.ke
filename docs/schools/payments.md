# Payments, banks and the school journey

How money moves on DriveRush, who sets what, and how to set it up for real.
The database side is `supabase/schemas/billing/` (see `docs/database-access.md`);
the Paystack calls are `app/lib/payments/`. The business side (who pays what,
worked examples of the split, every edge case) is in
[the business model](../business-model.md).

## The money (owner, 2026-11-25 and 2026-11-26)

- **Learners pay; schools pay nothing.** A pass is one calendar month of the
  full course (owner, 2026-12-06: `interval '1 month'`, so 6 Dec to 6 Jan and
  31 Jan to 28 Feb), never 60 days.
- **On their own:** the month pass (`learner_pass`), list price KES 1,200 a
  month, and the three-month pass (`learner_pass_3m`, KES 3,000 to start),
  all to DriveRush. The su sets both prices and runs offers on them (see
  [prices the su runs](#prices-the-su-runs-owner-2026-12-06) below).
- **Through a school** (its code, `driverush.ke/pass?code=HELTZ`): a month
  (`school_pass`) at the school's own price. There is no ceiling. The floor
  is one flat amount for every school (owner, 2026-12-06):
  `private.school_min_price(school)`, the `school_pass` plan's
  `min_school_price_kes` (KES 100, set by the su).
- **DriveRush's cut is the school's deal** (owner, 2026-12-03; a percentage
  since 2026-12-06): 10% to 50% of the school's price, 40% unless agreed
  otherwise (since 2026-12-10), set by staff per school, for a term. See
  [the deal](#the-deal-owner-2026-12-03) below.
- **The split happens at Paystack.** At checkout the deal's percentage is
  turned into whole shillings, rounded down (`private.deal_cut_kes`: KES 175
  of a KES 700 price at 25%; any part of a shilling stays with the school).
  Each school pass carries the school's subaccount and that cut as a flat
  amount (`transaction_charge`), with `bearer: "subaccount"`. Paystack's fee
  comes out of the school's share, so DriveRush always receives its whole
  cut. The exact charge overrides the subaccount's own split, so the
  shillings never depend on it; still, the subaccount's `percentage_charge`
  is the school's deal (owner, 2026-12-11), so Paystack's records and its
  emails say the agreed percentage. See
  [the split on Paystack](#the-split-on-paystack-owner-2026-12-11). A school's earnings are shown
  after that fee: what reaches its bank. Paystack settles the school's
  share to its bank itself; DriveRush never holds a school's money.
- **Joining by yourself:** KES 200 more on every pass, the self-enrolment
  fee, for a learner the school did not bring (owner, 2026-12-05). See
  [self-enrolment](#self-enrolment-owner-2026-12-05) below.
- **No more "30 more days"** (owner, 2026-12-06): the KES 300 extension
  (`learner_extension`) is switched off; a checkout for it is refused with
  `unknown_plan`. A learner renews with another month instead. A school's
  pass renews at the school's price.
- **7 free days for an invite** (owner, 2026-12-03): when a friend a
  learner invited buys any pass, `settle_payment` gives the inviter 7 days
  on their own track (no money, no journal entry), added after whatever
  runs there; a refund takes them back. See [invites](../invites.md).

The amounts are fixed in the database when a checkout starts
(`start_pass_checkout`, which reads the deal in force that day and, for an
own pass, `private.current_price`), never by the browser. The payment also
keeps the pass's length (`payments.period`), the list price
(`list_price_kes`) and the offer it got (`price_offer_id`), and
`settle_payment` uses that length. A later price, offer or deal change never
alters a payment. A price set
before the su raised the floor above it is refused at checkout
(`price_below_min`) until the school sets a new one; `school_pass_info.price_below_min` says so to the owner and
the console.

## Prices the su runs (owner, 2026-12-06)

The DriveRush su (role `driverush_su`, never plain staff) runs prices from
the console's Pricing page (`/console/pricing`). Every function is in
`supabase/schemas/billing/functions/pricing.sql`.

- **List prices** of the own passes (`admin_set_plan_price`). The rows in
  `supabase/migrations/20261124080100_reference_plans.sql` are only the
  first values now.
- **Offers** on the own passes only (`public.price_offers`,
  `admin_create_price_offer`, `admin_stop_price_offer`): a price below the
  list price, a label, and Kenyan days (the last day ends at midnight). One
  live or scheduled offer per pass at a time. While one is live, checkout
  charges it (`private.current_price`) and `/pass` shows it large with the
  list price struck out, the offer's name and the days left. A school's
  pass is never discounted: its price is its owner's.
- **School pass terms** (`admin_set_school_pass_terms`): the self-enrolment
  fee and the part of it that covers Paystack, a new school's first deal
  (`default_percent`, 10% to 50%), the lowest price a school may set
  (`min_school_price_kes`, KES 50 to 5,000), and a deal's months.
- **Free time** for one learner (`admin_grant_time`, "Give free time" on
  `/console/learners/:userId`): months and days on their own track, after
  what runs, with a note (source `grant`, plan `staff_grant`).
- **Free passes** by email (owner, 2026-12-18; below).
- **Written down.** Every change writes one append-only row in
  `public.platform_audit_events` (`private.platform_audit`,
  `supabase/schemas/audit/functions/platform_audit.sql`), which the su reads
  on the Pricing page.
- **Anyone can read today's prices:** `pass_prices()` and GET
  `/api/pass-offer` (`app/routes/api/pass-offer.ts`), which the offer banner
  under the top bar (`app/components/pass/offer-banner.tsx`) uses.

### Free passes

Owner, 2026-12-18: people who want to try DriveRush before they spend
their time bringing schools on (agents, partners, a school's owner deciding)
get a free pass, 3 months unless the su says otherwise (1 to 12).

- **The su sends it** from `/console/free-passes` ("Send a free pass",
  `admin_send_free_pass`): one email, a name to greet them (optional), the
  months and who it is for. One waiting free pass per email
  (`free_pass_invites`, `supabase/schemas/billing/tables/free_pass_invites.sql`).
- **DriveRush emails it** (`free_pass_invite`, queued in the same change)
  with a link to `/free-pass/:inviteId` (`app/routes/free-pass.tsx`). It is
  open 7 days from the last send, like every invite; "Email again"
  (`admin_resend_free_pass`, 5 sends, 10 minutes apart) reopens it, and the
  su can withdraw one still waiting (`admin_withdraw_free_pass`).
- **Only that email starts it.** The page is behind the wall: a guest signs
  in or signs up first. An account whose confirmed email is the invite's
  taps "Start my 3 months" (`accept_free_pass`); anyone else is told it went
  to another email (a masked hint, `free_pass_for_me`). Sign-up never takes
  one up by itself.
- **It is free time.** The months go on their own track after any pass
  running there (`private.add_free_time`, shared with "Give free time":
  source `grant`, plan `staff_grant`). Never a sale, never in the books.
- **Testers count as learners** in Growth and Insights like anyone else.
  The tag is the invite: the Free passes page lists who started each one,
  and the learner's console page shows "Tester" with the note.
- **Written down.** Sending, sending again, withdrawing and starting each
  write a row in `platform_audit_events` (`free_pass_sent`,
  `free_pass_resent`, `free_pass_withdrawn`, `free_pass_accepted`).
- Tests: `supabase/tests/database/free_passes.test.sql`.

**Launch** (owner, 2026-12-06): the su runs a "Launch month" offer, KES 10
for the month pass in December. School passes are never discounted.
`/pass` leads with the own passes; an invite link (`?invite=`) is the
school's own page (owner, 2026-12-11; `app/components/pass/school-invite.tsx`):
its logo, "Join (school)", its tagline, the price, three lines of what they
get and one Pay button, with no compare card, no own pass and no other way
in; "I go to a driving school" is a collapsed card that says
to ask the school to add you (no fee), then the school search, and a picked
school's card shows the total with the KES 200 self-enrolment fee.

## One pass at a time (owner, 2026-12-06)

- **Per track.** `start_pass_checkout` refuses (`pass_running`) while time
  still runs on the track the pass would go on: the own track for an own
  pass, the learner's track for that school for a school pass. The learner
  renews once it ends; `/pass` says "runs to <date>, you can renew from that
  day" instead of a button.
- **Different tracks still run in parallel.** A learner on their own pass
  can pay to join a school.
- **Money is never refused.** If two checkouts both get paid (two tabs),
  `settle_payment` starts the second when the first ends and writes a
  `settled_while_running` row in `public.platform_audit_events`.
- **Free time** (the referral's 7 days, the su's grants) is added after
  what runs.
- **Told twice.** `pass_ending_soon` says the learner can renew on the end
  day; `pass_ended` comes the day it ends (`private.notify_daily`). The
  pass status bar turns amber at 7 days left and red at 3
  (`app/lib/pass/pass-status.ts`).

## The deal (owner, 2026-12-03)

What DriveRush keeps of each pass a learner buys through a school is a deal,
set by DriveRush staff for that school (`supabase/schemas/billing/`:
`tables/school_deals.sql`, `functions/school_deals.sql`). Since 2026-12-06
(owner) it is a percentage of the school's price
(`school_deals.driverush_percent`, 10 to 50), no longer a fixed KES amount.

- **Made with the school.** "New school" in the console asks what DriveRush
  keeps ("DriveRush keeps (% of each pass)", 10% to 50%, 40% unless agreed
  otherwise) and the term in months (6). `admin_create_school` makes the
  first deal from today.
- **Changed with a new deal, never edited.** The school's Payments tab in the
  console, "Change deal" (`admin_set_school_deal`): a percentage, a start
  (today or later, never backdated, within a year) and a term, with a note
  the school reads. A percentage outside 10% to 50% is refused
  (`percent_out_of_range`). The form shows what each side gets at the
  school's price. The table is append-only (a trigger refuses any change but
  the notice and the owner's read, and any removal but the school's own).
- **The deal in force** is the latest that has started, by Kenyan date
  (`private.current_deal`, mirrored by `currentDeal` in
  `app/lib/payments/deal.ts`). One set to start later waits; one past its end
  carries on until a new one is set. A school with no deal pays the plan's
  `default_percent` (`private.deal_percent`).
- **Worked out at checkout.** `start_pass_checkout` turns the percentage
  into shillings, rounded down (`private.deal_cut_kes`, over
  `private.percent_of`), and the payment keeps the KES amounts
  (`driverush_share_kes`, `school_share_kes`) and the percentage it was sold
  at (`payments.deal_percent`; empty on own passes). The app does the same
  sum in `cutOf` (`supabase/functions/_shared/emails/deal-words.ts`), kept
  equal by `test/db/deal-cut.test.ts`.
- **Told to the owner.** The audit row (`deal_set`) tells the owner on the
  bell (`deal_changed`). The database queues the DealNotice with the
  agreement as a PDF (`deal_notice`, `private.email_deal_notice`) when a
  school is created with its owner's email, at every hand-over, and on every
  change (a school in set-up gets its newest deal at the hand-over); the
  email function marks it sent once it went (`notified_at`).
- **Read on the dashboard.** `/school/:schoolId/agreement` (owner and admins;
  in the owner's menu, linked from Passes): the deal in force in plain
  words, one set to start later, every deal before it, "I accept" for
  the owner (`school_acknowledge_deal`, recorded once, audited), a print
  stylesheet, and the PDF at `/school/:schoolId/agreement.pdf`. The words are
  one source for the email, the page and the PDF:
  `supabase/functions/_shared/emails/deal-words.ts`.
- **Accepted by the owner (owner, 2026-12-11).** DriveRush is the source of
  truth: a deal applies from its first day, and until the owner accepts the
  deal in force the school takes no new students
  (`private.school_deal_accepted`: the latest deal that has started has
  `acknowledged_at`; a school with no deal counts as accepted). Every way in
  is closed: `school_add_student`, `school_add_students`,
  `school_resend_student_invite` and `school_enrol_self_joined` call
  `private.assert_school_takes_students` (`payments_not_ready`, then
  `deal_not_accepted`); `start_pass_checkout` refuses a school pass with
  `school_not_taking_students` unless the learner already has an active
  link with the school (its own students renew); `pass_school_search`
  leaves the school out. Checkouts already started still settle.
  `school_pass_info` answers `deal_accepted` and `takes_students`; the
  dashboard shows "Accept your agreement with DriveRush" on every page
  (`school-layout.tsx`) and hides the add buttons. A deal set to start later
  can be accepted ahead; on its first day, unaccepted, it closes the gate.
  The daily job reminds the owner at 3 and 7 days (`deal_to_accept`) and
  tells staff at 7 (`deal_not_accepted_staff`). Tests:
  `supabase/tests/database/deal_acceptance.test.sql`.
- **Before it ends.** The daily job (`private.notify_daily`) tells the owner
  (`deal_ending`) and every staff member (`deal_ending_staff`) once, within
  30 days of the end of the school's latest deal.
- **The PDF** is made on the server with no library
  (`supabase/functions/_shared/pdf/simple-pdf.ts`: A4, the PDF's own
  Helvetica, wrapped text; the email function and the site's
  `agreement.pdf` share it):
  one page of text needs nothing heavier.

## Live classes (owner, 2026-12-18)

A school that wants live classes (live.driverush.ke,
[live/overview.md](../live/overview.md)) opts in, and DriveRush keeps its
live percentage more of each pass to pay for the video
([live/economics.md](../live/economics.md)). Schools still pay nothing.

- **The switch is a new deal** (`supabase/schemas/live/functions/live_deal.sql`):
  the deal's percentage and end stay, `school_deals.live_percent` is added
  or dropped, and any deal that starts later gets the same change. The
  owner switches on their dashboard's "Live classes" page
  (`school_set_live`, at the su's default) and is taken as accepting it;
  staff switch it on at any percentage in the su's range, or change or
  switch it off, on the school's console Payments tab
  (`admin_set_school_live`), and the owner must then accept the new deal.
  "Change deal" keeps the live percentage.
- **Only a school ready to take money.** On needs an active school, an
  approved bank live on Paystack and the deal in force accepted by the
  owner, and the deal plus live within the su's ceiling. Live classes run
  only while that holds (paused otherwise, said on both dashboards).
- **Each pass keeps its part.** The checkout fixes `payments.live_percent`
  and `live_share_kes` (inside `driverush_share_kes`, rounded down on its
  own); Paystack's `transaction_charge` carries it and the subaccount's
  `percentage_charge` is the deal plus live. The school's Passes page and
  `school_pass_info` say the live part apart.
- **The weekly hours** come from the live parts of the school's running
  passes (`private.live_allowance`), shown on both dashboards. The su's
  settings and every live school are on `/console/live`.
- **Words.** The agreement, its PDF and the DealNotice say the total and the
  live part; the help guide for schools says no percentage.

## Self-enrolment (owner, 2026-12-05)

A learner can find any school that takes payments on `/pass` ("Find my
school": a search by name or code, `pass_school_search`) and pay its pass
without its invite. That lets learners shop for a cheaper school than the
KES 1,200 own pass, and the school did not bring them. So:

- **The fee.** A learner the school did not bring pays a **self-enrolment
  fee** of KES 200 on top of the school's price
  (`self_enrol_fee_kes` of the `school_pass` plan), on every pass, decided
  at checkout (`private.self_enrol_fee_for`,
  `supabase/schemas/billing/functions/self_enrolment.sql`). There is none
  when the school invited them (a pending invite, even a lapsed one, which
  paying takes up), when the school enrolled them, or once the school has
  enrolled a self-joined learner as its own.
- **The school's share is untouched.** `transaction_charge` is the deal's
  cut of the school's price plus the fee less KES 6
  (`self_enrol_paystack_cover_kes`), which stays with the school to pay
  Paystack's fee on the extra 200. On a KES 700 price and a 25% deal (Heltz's): the
  learner pays KES 900, DriveRush receives KES 369 (175 + 194), the school
  KES 531 less Paystack's fee on 900. The deal's percentage and the floor
  apply to the school's price alone, never to the fee.
- **Told up front.** The pass card shows the school's price, the fee and
  how to avoid it ("Ask the school to enrol you on DriveRush"); "What your
  school sees" under the search says the same. The invite email says that
  joining through it is the school's price.
- **The school knows.** The roster says "Joined by themselves", the
  notification (`learner_self_joined`, `pass_renewed`) names the fee, the
  student's page explains it, and the Passes and Money pages mark the
  payment ("not from your share"). The agreement (`deal-words.ts`) has the
  clause.
- **The branch is optional.** With more than one open branch, the pass
  card has "Your branch (optional)", a searchable dropdown
  (`SearchableSelectField`, `packages/ui/src/components/ui/searchable-dropdown.tsx`)
  searched by name or town, starting at "Not sure yet". Left empty, the
  learner starts at the school's first open branch (oldest, then by name).
  The payment keeps whether they picked (`payments.branch_picked`), and the
  link keeps `branch_choice`: `picked` or `assigned`. The school sees it:
  "Branch not picked" on the roster, "(their pick)" or "(not their pick)"
  by the branch on the student's page with a "Move branch" prompt, the
  notification asks them to move the learner, and the CSV says "branch not
  picked". The owner or any admin moves them (a searchable dropdown too);
  a move clears `branch_choice`, since the school chose.
- **Enrol as your student.** On a self-joined student's page, the owner or
  an admin can take them on as the school's own
  (`school_enrol_self_joined`, once, never staff): their next pass is the
  school's price, and they are told (`enrolled_by_school`). How they came
  (`source`) is kept.
- **The receipt.** The learner's `pass_started` notification (email on) is
  the receipt: what they paid, the school's price and the fee.

## Joining is paying, and passes run side by side (owner, 2026-11-30)

- **A school's add is an invite, never a free link.** The learner joins by
  paying the school's pass: the invite's Join (account menu,
  `/account/schools`), the invite email and the bell's "(school) invites
  you" (owner, 2026-12-11) all open `/pass?invite=<linkId>`.
  The payment enrols them with the school.
- **Checkout needs a public school.** A school pass needs the learner's own
  invite or enrolment, or the school's code, and the school must be public
  (`private.is_active_school`: active, a logo, profile text, an open branch)
  and take payments. `pass_school_by_code` and `my_pass_offers` answer only
  for such schools, so a learner never pays into a half-made school.
- **Several passes at once.** Each pass belongs to a track: the learner's own
  (a pass on their own, or free time) or one per school they paid. Passes
  on different tracks run in parallel from the day they are bought, each
  with its own board progress. On the same track there is one pass at a
  time: the learner renews once it ends (see
  [one pass at a time](#one-pass-at-a-time-owner-2026-12-06)). `/pass` tells
  a learner with a pass running that a pass on another track is a second
  pass: its own month and its own progress.
- **The learner chooses** which pass the app loads (the account menu). A new
  pass is chosen at once. A pass that ended leaves its progress read-only,
  with "Renew it" and "Use my own progress". The school keeps seeing the
  student, marked "Pass ended (view only)". How tracks work in the code:
  [how-it-works.md](how-it-works.md).

## How a payment moves, start to finish

```text
learner ──pays──▶ Paystack checkout (M-PESA or card)
                      │  our reference dr_…, amounts fixed by start_pass_checkout
                      ▼
            charge.success webhook + /pass/done ──▶ verify with Paystack
                      │                               (reference, amount, KES)
                      ▼
            settle_payment: payment succeeded, the pass goes on its
            track (a school's track is made at the first payment, a copy
            of the board the learner was on), a school pass enrols the
            learner, journal entries post in the same transaction
                      │
        ┌─────────────┴──────────────┐
        ▼                            ▼
 DriveRush's cut               the school's share less Paystack's fee
 (Paystack balance)            (the school's subaccount)
        │                            │
        ▼  Paystack payout           ▼  Paystack payout (about 2 working days)
 DriveRush's bank              the school's bank
```

Supabase's jobs (pg_cron, owner 2026-12-09) ask Paystack again about a
payment still pending (the Edge Function `payments`, from half an hour
after its checkout), import Paystack's payouts every hour and earn what every
running pass used that day (plain SQL). That is all they do: a pass that
ends needs no job (its track turns read-only by itself). The schedule is in
[deploying](../deploying.md), The scheduled jobs.

## The books (owner, 2026-11-28)

Double-entry, on accrual (IFRS 15): a pass is service owed until its days
pass, so a sale is **unearned revenue** and becomes revenue day by day. The
database keeps the rules (`supabase/schemas/ledger/`):

- every entry balances (debits = credits, a deferred trigger at commit);
- entries are never changed or removed: a correction is a **reversal**;
- the same event posts once (an idempotency key per event);
- nothing is dated in a **closed month**; a late event goes in the open one;
- clients never write: `private.post_entry` is the one way in.

There are two kinds of book:

- **DriveRush's** (its own accounts): 1010 Bank, 1020 Paystack balance,
  2010 Unearned pass revenue, 2030 VAT payable (off until DriveRush
  registers), 3010 Retained earnings, 4010 Pass revenue, 4020 Platform fees,
  4030 Self-enrolment fees (earned at the sale: the fee pays for the
  enrolment, and a school pass is never refunded), 4090 Refunds
  (contra-revenue), 5010 Payment processing fees, 5020
  Chargebacks and disputes.
- **Each school's statement** (its account with DriveRush and Paystack, not
  the school's own books): 1010 Paid to your bank, 1020 Due from Paystack,
  4010 Pass sales (the school's price), 4020 Paystack fee covered by
  DriveRush (the KES 6 of a self-enrolment fee), 4090 Refunds and
  chargebacks, 5010 DriveRush fee, 5020 Paystack fees.

DriveRush books only its own cut of a school pass, as an agent for the
rest: the school's share never passes through DriveRush.

| Event                                                           | DriveRush's book                                                              | The school's book                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Own pass, KES 1,200, fee 15                                     | Dr 1020 1,185, Dr 5010 15 / Cr 2010 1,200                                     |                                                                     |
| School pass, KES 1,000 (a 25% deal, the school pays the 15 fee) | Dr 1020 250 / Cr 2010 250                                                     | Dr 1020 735, Dr 5010 250, Dr 5020 15 / Cr 4010 1,000                |
| Joined by themselves, KES 700 + 200 fee (25%, fee 13.50)        | Dr 1020 369, Dr 5010 6 / Cr 2010 175, Cr 4030 200                             | Dr 1020 517.50, Dr 5010 175, Dr 5020 13.50 / Cr 4010 700, Cr 4020 6 |
| Each night                                                      | Dr 2010 / Cr 4010 or 4020, for the days used                                  |                                                                     |
| Paystack payout                                                 | Dr 1010 / Cr 1020                                                             | Dr 1010 / Cr 1020                                                   |
| Refund of an own pass (su, console Payments)                    | Dr 2010 (unearned part), Dr 4090 (earned part) / Cr 1020 1,200; the pass ends |                                                                     |
| A school pass reversed anyway (dispute)                         | Dr 2010 / Dr 5020 / Cr 1020 250, flagged                                      | Dr 4090 735 / Cr 1020 735                                           |

School passes are never refunded by DriveRush (owner, 2026-11-28). A refund
webhook is believed only after Paystack's own refund list confirms it.

Where to read them:

- **Console, Finance** (staff; changes su only): overview, journal (and
  adjusting entries and reversals), each account's ledger with a running
  balance, the trial balance, income statement by month and balance sheet,
  Paystack payouts checked against their sales, and closing months. CSV on
  every table. Every dated list is newest first, its CSV too (owner,
  2026-12-15): an account's ledger shows each line with the balance after
  it, the opening balance at the bottom.
- **A school's Money page** (its owner only): the month's statement: each
  pass, DriveRush's fee, Paystack's fee, what is the school's, payouts, and
  what Paystack still owes. Branch admins keep the Passes page's list.

### Payouts

Paystack sends no webhook for payouts (its webhooks are charges, refunds,
transfers we start and disputes), so the hourly check asks (below; owner
2026-12-16, every two hours before). It asks `GET /settlement` for
DriveRush (`subaccount=none`) and each school with money in flight over
the last 30 days (as far back as the check looks for a sale's payout), and
for the references each one paid, every page: DriveRush's at
`GET /settlement/:id/transactions`, a school's at
`GET /transaction?subaccount_settlement=<id>`, as Paystack's own dashboard
asks (owner, 2026-12-18: asked the first way, a school's payout lists no
sales, and the Gonasi test school's 12901328 said it paid nothing). A paid
payout recorded with no sales (Paystack did not list them, or the call
failed) is asked about again every run until they come, and they are
filled in without posting it again (`recorded_settlements`,
`ledger_record_settlement`). A
school's payouts are asked for by its subaccount's **number** (`id` of
`GET /subaccount/:code`, the one Paystack's dashboard puts in
`?subaccount=`, kept in `school_subaccounts.paystack_number` once asked),
never its `ACCT_` code: asked by code, none of the Gonasi test school's
payouts came back and its Money page said nothing reached its bank (owner,
2026-12-15). A list holding a payout already recorded for another payee
(Paystack ignored the filter) is refused whole (`settlements_elsewhere`). Settlement amounts are subunits: the first live payouts
matched their sales to the cent.

Paystack's fee is kept to the cent everywhere (`payments.fee_kes`): a KES
10 own pass's fee is a fraction of a shilling, a school pass's comes out of the
school's share. The console's Payments totals split the fees by who bears
them and show what reaches each bank; a school's Passes earnings show each
pass's price, DriveRush's share, Paystack's fee and what reached its bank.

### The check against Paystack (owner, 2026-12-15)

Paystack is the source of truth for money; the database is its copy
(payments and fees from its verify, payouts from its settlements). Every
check used to look at what arrived and none at what should have, so the
schools' payouts went unimported for days and nothing said so.

Since 2026-12-16 it runs every hour as queued jobs, built for a thousand
schools (`ledger/functions/paystack_runs.sql`). At ten past every hour
`payment-checks` calls `private.start_paystack_run('hourly')`, which
records a run (`paystack_runs`) and queues its jobs on pgmq
`paystack_jobs`: one for DriveRush's own payouts and Paystack's balance
(`GET /balance`), one for each school with money in flight
(`private.schools_with_money_in_flight`: a sale of the last 30 days no
paid payout covers, or a payout still on its way; an idle school costs
nothing), and one for each six hours of Paystack's payments. An hourly run
reads the last day's payments; the first after 05:00 Nairobi is the day's
and reads the week. One run at a time: an hour that finds the last still
going waits, and a run stuck three hours is closed saying so. The
`payments` function (task `queue`, woken by `payment-queue` every minute
while jobs wait, and by itself when it stops with jobs left) claims ten at
a time (`claim_paystack_jobs`, hidden three minutes), works four at once,
at most forty or a minute a call, and says how each went
(`finish_paystack_job`): Paystack asking it to slow down or failing on its
side gives the job back; one read five times is given up as a
`job_problem`. A payments job hands Paystack's payments (`GET
/transaction`, every page, an hour wider on each side) to
`private.paystack_payment_issues`, compared at once; the last job closes
the run (`finish_paystack_run`) into one row in `paystack_checks`, its
jobs' problems first, then the book-wide issues
(`private.paystack_book_issues`). "Check now" on Finance starts a run the
same way (`admin_run_paystack_check`) and the page shows it under way.
`private.record_paystack_check` does the same in one call, for the tests.
The kinds:

| Kind                   | Means                                                                        |
| ---------------------- | ---------------------------------------------------------------------------- |
| `paystack_only`        | Paystack took a payment DriveRush has no record of                           |
| `not_ours`             | a payment on the business that is not a DriveRush checkout (not `dr_`)       |
| `paid_not_settled`     | Paystack took it, DriveRush has it pending or failed: a learner with no pass |
| `settled_not_paid`     | DriveRush has it paid, Paystack does not                                     |
| `refunded_at_paystack` | Paystack reversed it, DriveRush still has it paid                            |
| `amount_differs`       | both paid, not the same shillings                                            |
| `fee_differs`          | Paystack's fee and ours a cent or more apart                                 |
| `not_paid_out`         | a sale more than three working days old in no paid payout of its payee's     |
| `payout_differs`       | a paid payout that is not what its sales add up to                           |
| `payout_without_sales` | a paid payout whose sales Paystack did not list                              |
| `job_problem`          | a job's problem word for word, a job given up, or a run that never finished  |
| `paystack_unreachable` | some of Paystack's payments could not be read (the rest is still checked)    |

Payments are compared when created between seven days and three hours ago
(by then the webhook, the return page and the reconcile job have settled
them). A school pass needs two payouts: DriveRush's (its cut) and the
school's (its share less the fee); a sale in another account's payout, or
in one still on its way, does not count. Working days are Monday to Friday
in Nairobi; public holidays are not known, so the check waits three where
Paystack takes two. Paystack's balance is shown beside "At Paystack" in the
books, never compared: Paystack does not document what it holds. A check
that finds something tells staff (`paystack_out_of_step`, bell and email,
once a Nairobi day) and lists each one with what to do on
`/console/finance`; a check older than three hours shows as late.

## A school's bank

1. **The owner sends it.** Dashboard, Passes tab, "Your bank": bank, account
   number, account name, then a check step that shows the whole account
   back (`BankCheck`, `ModalForm`'s `check`) before it is sent.
   - The bank is picked from Paystack's list, searched as they type
     (`/api/paystack-banks`, `AsyncSearchableSelectField`, read only when the
     form opens). The search compares letters and digits only
     (`app/lib/payments/bank-search.ts`), so "I&M" finds Paystack's "I & M
     Bank Kenya Ltd". The account number may be typed with spaces or dashes;
     they are dropped (`tidyAccountNumber`, and the function's contract).
   - The server checks the owner and that the bank code is on Paystack's
     list (`unknown_bank` otherwise, before Paystack is asked), makes a
     Paystack subaccount and records it as **waiting**
     (`school_request_bank`, service role only).
   - The subaccount carries the **school's name** as `business_name`, the
     owner's name and email (and the school's phone) as its primary
     contact, a description and `metadata` (`school_id`, who sent it,
     `source`), so it is easy to find on Paystack's dashboard, and the
     school's deal as its `percentage_charge`.
   - Only "Equity ••4321" and the account name are stored here; the details
     stay with Paystack.
   - Every staff member hears on the bell and by email (the `bank_to_check`
     notification, made from the `bank_sent` audit row:
     [notifications](../notifications.md)), and the console shows "1 bank
     waiting for a check".
   - Every owner of the school is emailed at once (`bank_change`, state
     `requested`; owner, 2026-12-15): the bank's masked label, the account
     name, when, that DriveRush checks it before any money goes there, and
     "if this was not you, call DriveRush at once and change your
     password". A bank sent from a stolen owner account is seen before
     anyone approves it.
2. **Staff check it.** Paystack cannot check a Kenyan account number, so call
   the school and compare it with their bank letter. Approve shows what
   Paystack holds (`/bank-status` through `/api/school-bank-status`, staff
   only, `PaystackBankCheck`): its bank, the last four digits, the account's
   name if Paystack has one, and whether the subaccount is **verified on
   Paystack's dashboard**. Paystack holds a new subaccount's first payout
   until someone presses Verify there (Dashboard, Subaccounts); no API can,
   so the console warns and links to it but never blocks Approve (owner,
   2026-12-10). The live bank's row on the Payments tab shows the same
   badge. Then, on the school's console page, Payments tab:
   - **Approve:** it goes live and the old subaccount is switched off on
     Paystack. The owner is emailed.
   - **Turn it down, with a reason:** it is switched off. The owner reads the
     reason on their dashboard and by email.
3. **While a change waits,** the live bank keeps being paid. The owner may
   send another in its place ("Send a different bank": the one it replaces
   is switched off on Paystack) or withdraw it (`school_withdraw_bank`,
   owner only, audited `bank_withdrawn`, the route
   `passes/bank/withdraw`). Every bank sent is a Paystack subaccount that
   staff check by phone and verify on Paystack's dashboard, so a bank
   changes rarely (owner, 2026-12-19; see How often a bank may change).
4. **A DriveRush su can also set a bank they have already checked** ("Set the
   bank yourself"). It goes live at once. Other staff review the owner's
   request instead (`consoleAction` in `app/lib/console/action.server.ts`
   and `admin_set_school_payments` both refuse them). Every owner is
   emailed in the same transaction (`bank_change`, state `set`: live now),
   only when the subaccount is new; a code change emails nobody. So no
   school's money moves to a bank its owner was not told of, whoever
   changed it.

### How often a bank may change (owner, 2026-12-19)

`supabase/schemas/billing/functions/bank_rules.sql`, the numbers in
`private.bank_rules()` mirrored by `BANK_RULES`
(`app/lib/payments/bank-rules.ts`, parity test `test/db/bank-rules.test.ts`):

- **A live bank stays 30 days** from when it went live
  (`school_payment_settings.bank_live_since`, set by a trigger whenever the
  live subaccount changes: an approval or su's own bank). Before then a new
  send is refused (`bank_too_soon`). A bank of an older Paystack business
  holds nothing.
- **At most 3 banks are sent in any 30 days** (`bank_limit`), counted from
  the `bank_sent` audit rows: a replaced, withdrawn or turned-down bank
  still counts.
- **Staff may allow an early change** (a wrong account approved, a bank
  closing): "Allow an early bank change" on the school's console Payments
  tab, with a reason (`admin_allow_bank_change`, audited
  `bank_change_allowed`, the owner hears by bell and email). It lasts 7
  days and ends when a bank goes live.
- **Asked before Paystack.** The payments function asks
  `school_bank_send_blocked` before Paystack makes a subaccount, so a
  refused bank leaves no subaccount behind; `school_request_bank` checks
  again. su's "Set the bank yourself" is never held back.
- **Said on both dashboards** (`school_bank_rules`, the owner, admins and
  staff): from when a different bank may be sent, the sends left, an early
  change allowed; "Change bank" stays on the page, disabled with the reason.

### Paystack's Verify, in one list

Paystack holds a new subaccount's first payout until someone presses
Verify on its dashboard, and no API can. The console's Payments page lists
every live or waiting subaccount Paystack has not verified
(`admin_subaccounts_to_verify`, from what the sync last read), live banks
first, with a link to Paystack's subaccounts. Verify there; the next sync
(or "Bring Paystack in step") takes it off the list. Live classes and deal
changes never need Paystack's dashboard: the sync updates the split by
API, and every checkout sends the exact shillings anyway.

A school is not taking payments until it has a live bank. Its set-up
checklist in the console says so. Nor does it take students (owner,
2026-12-11): until a bank DriveRush approved is live
(`private.school_takes_payments`), `school_add_student`,
`school_add_students`, `school_resend_student_invite` and
`school_enrol_self_joined` refuse with `payments_not_ready`, and the
dashboard hides "Add student" and "Add many" with _You can add students
once DriveRush has approved your bank._

### Paystack in step with DriveRush (owner, 2026-12-11)

DriveRush is the source of truth for every subaccount; the `payments`
function puts Paystack in step, using its whole subaccount API (create,
fetch, list, update; Paystack has no delete, so a subaccount is retired by
`active: false`).

- **Every subaccount we make is recorded** in `public.school_subaccounts`
  (`record_school_subaccount`; `source` is `bank-request`, `bank-set`,
  `existing` for those made before this table, or `found` for one the
  sweep adopted). No client reads it; staff see it through
  `admin_school_subaccounts`.
- **What Paystack should hold** is `private.paystack_expected(school)`:
  for each recorded code its role (`live`, `pending` or `retired`),
  whether it should be on, the deal's percentage (`percentage_charge` is
  DriveRush's share, so Paystack's dashboard shows the school's 100 minus
  it), and the details from `paystack_school_details`: the school's name
  as `business_name`, the owner's name, email and phone as the contact,
  and `metadata` (`school_id`, the school's code) Paystack keeps as JSON.
- **The sync** (`supabase/functions/payments/paystack-sync.ts`) fetches
  each subaccount, compares it with the expected row and a digest of the
  details last applied (`applied_hash`), updates what differs
  (`PUT /subaccount/:code`), and records Paystack's answer
  (`record_paystack_state`: split, on or off, verified, what it fixed, or
  the error). A subaccount made in the last 10 minutes is left to the
  request that made it. Made-up codes (`ACCT_demo_`, `ACCT_local_`) are
  recorded without calling Paystack.
- **When it runs.** Triggers mark the school
  (`school_payment_settings.paystack_sync_requested_at`) when anything
  Paystack shows changes: a new deal, a bank going live or waiting, the
  school's name, the owner or their name, email or phone. `pg_net` wakes
  the function (`kick_payment_jobs('paystack')`), which syncs the marked
  schools and clears the mark (`paystack_sync_done`). The bank routes
  (`/bank-request`, `/bank-set`, `/bank-review`) sync the school as they
  finish; "Change deal" calls `/split-sync`, now a full sync of the school.
- **The sweep.** The reconcile job (when `paystack_sweep_due`) lists every
  subaccount on Paystack: one carrying our `school_id` but not recorded is
  adopted as `found` and put in step; one with no `school_id` of ours is
  never touched.

The console's Payments tab lists every subaccount under "At Paystack,
every subaccount" with its role, split, on or off, verified, when it was
last checked and what was fixed, and "Bring Paystack in step" when one
differs. The owner hears of a new deal by the DealNotice email with the
agreement (`email_deal_notice`), which asks them to accept it.

### Moving Paystack business (owner, 2026-12-15)

DriveRush took money first on the owner's Starter Business "Gonasi"
(1556840) and, from 15:36 Nairobi on 2026-12-15, on Gonasi Systems'
registered business 2142058, which pays Gonasi Systems' own bank. Paystack
moves nothing between businesses: payments, fees, payouts, refunds,
disputes and subaccounts stay where they were made, and the payments
function holds only the new key. So the switch is data
(`paystack_businesses`, written by the migration that records it;
`private.paystack_since` is the latest business's start), and whatever
DriveRush recorded before it is the older business's:

- the check against Paystack leaves out payments made, sales settled and
  payouts imported before it;
- the payout import and the subaccount sync stop asking about subaccounts
  made before it (`private.subaccount_is_current`);
- a school whose bank is a subaccount of the older business takes no
  payments until its bank is set again (`private.school_takes_payments`):
  su's Set bank on its console Payments tab, or the owner sends it again
  and staff approve it.

The money is one set of books (DriveRush's ledger) across both businesses.
What was on its way at the older business is reconciled by hand, on its
own Paystack dashboard. Its payouts are never imported (the payments
function's key is the current business's), so a school paid by it would
read "Paystack owes you" for money already in its bank (owner,
2026-12-15). The console's Finance, Payouts page lists every share of an
older business's payment that no payout in the books has paid yet
(`admin_older_payouts_due`, staff), and su copies each payout from that
business's dashboard with "Record an older payout"
(`/console/finance/payouts/record`, `admin_record_payout`): who it paid,
the business, its payout number, day and amount, and the references of the
payments it paid out. It is recorded and posted exactly as an imported
payout is (`ledger_record_settlement`, `raw.source = 'by_hand'`), checked
against those payments, audited (`older_payout_recorded`), refused twice,
and left out of the nightly check. A payout the import saw before the
switch while Paystack still had it pending is completed the same way
(it was never in the books); one already paid is refused. If that payout's
cash was put in the books by an adjusting entry meanwhile, reverse the
entry (Journal, "Reverse") once the payout is recorded. Work the list until it is empty. Any
refund or dispute of a payment made there is refunded there and recorded
here, and its CSV exports of transactions and settlements are kept with
the books.

Why a school's payouts at the older business were never imported: until
2026-12-15 15:12 the import asked Paystack for a school's payouts by its
`ACCT_` code, which Paystack ignores (it filters by the subaccount's
number), so it was answered with DriveRush's own payouts and recorded
none for the school. The import now asks by the number and refuses an
answer that is DriveRush's own payouts.

### What Paystack can and cannot check in Kenya

- **Banks:** `GET /bank?country=kenya&currency=KES`, Kenyan banks with
  `type: kepss`, refreshed daily into `public.paystack_banks`. A Kenyan
  bank is named by its code alone: Paystack has no branch codes and no
  branch list, so the form asks for no branch.
- **No account lookup:** `/bank/resolve` works only in Nigeria and Ghana,
  `/bank/validate` only in South Africa. A Kenyan account's name comes back
  empty. So the form's check step, the phone call and Paystack's own Verify
  are the checks.
- **Banks only:** a subaccount settles to a bank. M-PESA, a Till or a
  Paybill as a school's payout is documented for the main account only, so
  `mobile_money` stays out of the list.
- **Payouts** go to the bank about two working days later (KES minimum 100)
  and are read by the daily job (`GET /settlement`); Paystack sends no
  webhook for them.

## Emails (`supabase/functions/_shared/emails/`)

| Who gets it | When                                                               |
| ----------- | ------------------------------------------------------------------ |
| the owner   | invited to run a school (a hand-over, or a new owner): to accept   |
| an admin    | invited to a school's team: to accept                              |
| a student   | invited by a school, with Join to its checkout (and "Email again") |
| the owner   | their bank approved or turned down                                 |
| every owner | a bank sent for the school, or set by DriveRush (`bank_change`)    |
| the owner   | their school's deal (the first, and every change), PDF attached    |

The deal's email names the percentage in its subject ("Your agreement with
DriveRush: 25% of each pass", or "Your deal with DriveRush changes: 25% of
each pass from <date>") and, like the Agreement page and the PDF, gives an
example at the school's price ("at your price of KES 700, DriveRush keeps
KES 175 and you get KES 525, less Paystack's fee").

Everything else that touches money reaches people as a notification, in the
app and by email when their switch is on: staff hear of a bank to check
(`bank_to_check`), owners and admins of a learner who paid
(`learner_joined`, `learner_self_joined`, `pass_renewed`, with the
self-enrolment fee when there is one), a learner of their pass through a
school with what they paid (`pass_started`, the receipt) and of being
enrolled by a school they joined by themselves (`enrolled_by_school`), a
learner of a pass ending (`pass_ending_soon`) and ended (`pass_ended`), an owner of a new deal (`deal_changed`,
email off: the DealNotice says more) and an owner and staff of a deal
ending (`deal_ending`, `deal_ending_staff`). The bank decision's own kinds
(`bank_approved`, `bank_refused`) have their email off by default, since
the email above says more. See [notifications](../notifications.md).

How they are sent (owner, 2026-12-09): the database function that makes the
change queues the email in the same transaction, and the Edge Function
`notification-emails` sends it seconds later
([../notifications.md](../notifications.md#driverushs-own-emails)), through
Resend live (its `RESEND_API_KEY` and `EMAIL_FROM`, on a domain verified in
Resend) and the local Mailpit (http://127.0.0.1:54724) locally. A failed
send is tried again, and never undoes the change.

## Live dashboards (realtime)

The school dashboard and the console update themselves
(`app/lib/realtime/use-live-revalidate.ts`).

- **Topics.** Triggers broadcast on private topics `school:<id>` and
  `console` (`supabase/schemas/realtime/school_broadcasts.sql`) when a payment
  settles, a student or admin changes, or a bank or price changes.
- **No data in the message.** It says only which table changed. The page
  re-runs its loaders, so row level security decides what it sees.
- **Who may listen.** The policy on `realtime.messages`: a school's owner and
  admins on their school, staff on everything, each person on their own
  `user:<id>` (progress and the notification bell).
- **Fallback.** A slow poll while the tab is visible.
- **Live:** Realtime settings, "Allow public access" off (private channels
  only; `npm run setup:production` sets it).

## Setting it up for real

Every setting below is written by `npm run setup:production`
([deploying.md](../deploying.md)): the site's in Netlify's settings
(asked once, then kept), Paystack's key as a Supabase project secret only
(owner, 2026-12-09: every Paystack call is the Edge Function `payments`'s;
asked each run, Enter keeps Supabase's).

1. **Paystack (Kenya).**
   - `PAYSTACK_SECRET_KEY`, the `payments` function's alone; it also signs
     the webhooks. Production takes
     real money on the live key (`sk_live_…`, never anywhere else) of
     Paystack business 2142058, Gonasi Systems trading as DriveRush
     (owner, 2026-12-15; see Moving Paystack business). A `sk_test_` key
     still works (setup says so: no real money moves).
   - Webhook URL: `https://uknkeasnhufgbpmxpcss.supabase.co/functions/v1/payments/webhook`
     (the Edge Function `payments`, owner 2026-12-09); callback
     URL: `https://driverush.ke/pass/done` (both live mode).
   - Moving to another business: see Moving Paystack business.
   - Channels: M-PESA and card.
2. **Resend.**
   - Verify the sending domain (driverush.ke).
   - `RESEND_API_KEY` and `EMAIL_FROM` are the email function's alone, as
     Supabase project secrets (the site sends no email; setup asks the key
     each run, Enter keeps Supabase's). `EMAIL_TOKEN_SECRET` is in both
     (the function signs stop links, the site checks them).
3. **The site and the jobs.**
   - `APP_ORIGIN=https://driverush.ke`: every link in an email and
     Paystack's return address use it, never the request's Host. It is
     required everywhere (`app/lib/env/schema.ts`).
   - The `payments` function's `PAYMENT_JOBS_SECRET` and `SITE_URL`
     (where Paystack sends learners back), and the jobs secret in Vault for
     pg_cron: setup sets them all.
   - The bank forms search Paystack's Kenyan banks in
     `public.paystack_banks` (`/api/paystack-banks`), which the daily job
     refreshes; no page asks Paystack for the list.
4. **No launch switch** (owner, 2026-12-03). The paywall is on wherever
   accounts are; locked levels and lessons send learners to `/pass`.
5. **A first real run on driverush.ke** (owner, 2026-12-08: payments are
   mocked locally, and production takes real money on the Gonasi
   business's live key). The tests never call Paystack for real (they use
   the stand-in).
   - With the live key and its webhook at the `payments` function:
     - an owner sends a real bank;
     - staff approve it (the subaccount is made on the Gonasi business);
     - a learner pays through the code by M-PESA or card.
   - Then check that the payment settles once, the pass opens, the earnings
     show the school's share, and Paystack's dashboard shows the split.
6. **For each school:** the owner sends the bank and staff approve it, or
   staff set a checked bank themselves.

## Locally

- `npm run db:seed` gives every demo school a made-up live bank
  (`ACCT_demo_…`; Paystack is never called for these).
- Petanns also has a new bank waiting, so the review shows in the console.
- `npm run dev` pays on the stand-in Paystack (`e2e/support/fake-paystack.ts`,
  started beside the app): a "Fake Paystack" page with Pay and Cancel, signed
  webhooks at once, payouts on demand. Real checkout is tried on
  driverush.ke, which takes real money (owner, 2026-12-08).
