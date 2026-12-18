# The console and the school dashboard

**Audience: DriveRush staff and school owners.** What every page shows, what
each button does and which window it opens, written for someone who has
never seen the code. Each page also names the file it lives in, for
developers; the story behind them is [how-it-works.md](how-it-works.md).

There are two places to work:

| Where               | For                                             | Address                     |
| ------------------- | ----------------------------------------------- | --------------------------- |
| The staff console   | DriveRush staff (admin and su)                  | `/console`                  |
| The school's own    | a school's owner and its branch admins          | `/school/:schoolId`         |
| A learner's schools | anyone a school added, and anyone buying a pass | `/account/schools`, `/pass` |

Both dashboards work the same way. A page shows things and links; **every
change opens in a window over the page** (a modal), and its address is a
real link you can share or reload. Closing it, or saving, takes you back to
the page under it. Lists keep their search, filters and page in the address,
so a link to "the second page of schools in set-up" opens exactly that. Both
update themselves while open: when a learner pays, joins or a bank is
approved, the page shows it within a couple of seconds, with no reload.

## Part 1: the staff console

### Getting in

Sign in with Google or with your email and password. The console opens only
for an account with a DriveRush staff role (`driverush_admin` or
`driverush_su`) on a Google or password session. If you signed in with an
emailed code (as after a password reset), the console asks you to sign in
again: the role is yours, the door is not. Anyone else sees "Staff only".
The gate is `app/lib/console/gate.server.ts`; the frame, side menu and top
bar are `app/routes/layouts/console-layout.tsx` and
`app/components/console/shell.tsx`, the menu itself `app/lib/console/nav.ts`.

**admin or su?** Both run schools. su can also change the books, refund a
payment, set a school's bank directly, run prices and give free time (owner,
2026-12-06), and add or remove staff.

The menu: **Overview**, **Schools**, **Promotions**, **Learners**,
**Insights**, **Growth**, **Payments** (with a count of banks waiting for a
check), **Pricing** (su only), **Finance**, and **Staff** (su only).

### Overview: `/console`

`app/routes/console/overview.tsx`. It adds nothing of its own; every figure
opens the page behind it.

- **Needs you:** banks owners sent that wait for your check (each opens the
  school's Payments tab), and how many schools are still being set up (opens
  the list filtered to them). "Nothing is waiting" when both are clear.
- **At a glance:** schools, setting up, sponsoring now, banks to check.
- **Converting** (the last 30 days): new learners, how many of them paid,
  and that as a share. Each tile opens Growth.
- **Money this month:** what learners paid, what DriveRush kept, what
  schools earned, Paystack's fees.
- **Newest schools.**

### Growth: `/console/growth`

`app/routes/console/growth.tsx` (owner, 2026-12-03: "we need to see how
everything is doing, how well we are converting users to paid"). The last
7, 30 or 90 days (**Period**, kept in the address as `?period=`). Every
figure says what it means beside it.

- **Converting:** the funnel of the period's new learners, each step with
  its count and its share of the step before: **New learners** (made an
  account), **Started learning** (opened a level, a lesson or the signs),
  **Saw an offer** (met a locked level or an offer card), **Started paying**
  (opened Paystack's checkout), **Paid**. Each step counts who got at least
  that far (a school's learner may pay without seeing an offer). Above it:
  the share of new learners who paid, the median days from sign-up to the
  first pass, and how many checkouts were paid (still waiting, failed).
- **Where offers work:** each offer surface (board wall, lesson wall, signs
  limit, free board done, free theory done, streak, invite a friend), how
  many learners were shown it, and how many bought a pass within 7 days of
  first seeing it. From the `offer_shown` learner event
  ([analytics](../analytics.md)).
- **How buyers came:** passes paid in the period by how the buyer came: a
  school's invite, a school's class, a school's code (no invite), a
  friend's invite link (`referred_by`), a Meta ad (`ads_meta`), a TikTok ad
  (`ads_tiktok`), another tagged link (`campaign`), or direct. Buyers,
  passes, share, what they paid. The ad channels come from the learner's
  first tagged visit (`public.learner_acquisition`, owner 2026-12-06; see
  [analytics](../analytics.md)).
- **Campaigns:** sign-ups by campaign (`utm_campaign`), how many of them
  paid, and the rate.
- **Money by month:** the last 6 months as bars (DriveRush earned, schools
  earned) and a table: own passes, school passes, what learners paid,
  what DriveRush earned (its own passes less Paystack's fee, plus each
  school's cut), what schools earned (their share less the fee), and the
  average cut a school pass gave DriveRush. This month's figures as tiles.
- **Schools:** every live school, the best sellers of the period first:
  current students, passes, what learners paid, DriveRush's cut, the deal
  in force (its percentage, "25% a pass") and when a student last
  practised. A name opens its Reports tab.
- **Promotions:** how often each promotion is seen is counted in PostHog
  only (`promo_shown`); the section links there and to Promotions.

Reads: `admin_conversion(days)` and `admin_revenue_months(months)`
(`app/database/console/growth.ts`), staff only.

### Liveries: `/console/liveries`

`app/routes/console/liveries.tsx` (owner, 2026-12-16). Every school's cars
on the board, twelve liveries a page, the newest first: live ones and
drafts (or only one of them, or retired ones), searched by the school's
name. **Every vehicle** shows each school's eight cars in a row; one vehicle
(`?car=lorry`) shows that car across the schools, side by side. A car opens
the school's Livery tab on that livery with the car open in 3D; **Preview**
opens the livery on the board.

Read: `listFleet` (`app/database/schools/fleet.ts`), `school_liveries` as
staff (row level security: staff read every livery). The car pictures are
taken in the browser: one hidden canvas draws each car in turn
(`app/components/livery/car-still-studio.tsx`, the queue in
`app/lib/board/car-stills.ts`), only for cards near the screen, and keeps
them for the visit. Liveries still have no stills of their own.

### Schools: `/console/schools`

`app/routes/console/schools.tsx`, list in
`app/components/console/school-list.tsx`.

- **Search** by name, short name or owner's email.
- **Filters:** status (setting up, active, suspended, archived), livery
  (live, draft only, none), sponsoring (now, not).
- Each row opens the school's page. Twenty at a time, with pages.

**New school** (`/console/schools/new`, `app/routes/console/school-new.tsx`):

| Field                            | Means                                                                            |
| -------------------------------- | -------------------------------------------------------------------------------- |
| School name                      | as learners will read it                                                         |
| Short name (for links)           | the slug in its public page's address, and the start of its pass code            |
| Owner's email (optional)         | leave it empty to set the school up first                                        |
| DriveRush keeps (% of each pass) | the school's deal: 10% to 50% of the school's price, 25% unless agreed otherwise |
| For (months)                     | the deal's term, 6 by default                                                    |

- **Without an email** the school starts **in set-up**: hidden from learners,
  the board and the site, and nobody is emailed about it until you hand it
  over. This is the usual way.
- **With an email** it is live at once and its owner is emailed (added if
  they have an account, invited if not), with a second email: the deal, the
  agreement attached as a PDF. A school set up first sends it at the
  hand-over.

Either way the console opens the new school's page.

### One school: `/console/schools/:schoolId`

`app/routes/console/school.tsx`. "All schools" goes back to the list with
the search you had. The header shows the name, its status, its short name
and its owner (or "Invited ..." or "No owner yet"), with two buttons:

- **Hand over** (in set-up) or **Change owner** (after):
  `app/routes/console/school-hand-over.tsx`. Type the owner's email.
  - A school in set-up goes live ("Hand over and go live"). The owner is
    emailed what DriveRush did and what is left for them; every admin you
    invited during set-up is emailed now, with their branches.
  - A live school changes hands. You may keep the old owner on as an admin
    of every branch.
  - The owner is always invited (owner, 2026-11-30): account or not, they
    own the school once they accept on `/school`. You are never told
    whether the email has an account. An owner invite that ran out shows on
    the Set-up tab: hand over again.
- **Change status:** `app/routes/console/school-status.tsx`. Active,
  suspended or archived. A suspended or archived school is off the site and
  the board, its learners lose its cars, and its owner and admins can read
  their dashboard but change nothing. A school in set-up cannot be made live
  here: the window says "Hand it over to make it live" and the button stays
  off.

The tabs:

| Tab         | Shows                                                                           | Changes (each opens a window)                               |
| ----------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Set-up      | totals and the guided list                                                      | hand over, status                                           |
| Profile     | what learners read, logos, each branch's details                                | edit profile, upload a logo, a branch's details             |
| Branches    | each branch with its admins and students                                        | add branch, edit (rename, move, close, reopen)              |
| Team        | the owner, admins and waiting invites                                           | add admin, change branches, remove, withdraw, email again   |
| Students    | the school's learners, read only                                                | none                                                        |
| Activity    | the school's whole audit trail                                                  | none                                                        |
| Livery      | the school's liveries                                                           | upload, preview, publish, retire, delete                    |
| Payments    | paid to its bank, Paystack owes it, code, price, bank, a bank waiting, earnings | approve or turn down a bank, change code, set the bank (su) |
| Sponsorship | when the site names it among the board's schools                                | new period, end one                                         |
| Invites     | every invite and where it stands                                                | none                                                        |
| Theory      | the theory course across its students                                           | none                                                        |
| Reports     | a month of the school, as its owner reads it                                    | none (print, CSV)                                           |

A small "1" on Livery means a draft is waiting; on Payments, a bank is
waiting.

#### Set-up (the first tab)

`app/routes/console/school-setup.tsx`, the list in
`app/components/console/school-setup.tsx`. Four totals (open branches,
team, students, students with a pass), then **"Set it up, then hand it
over"**, five steps in the order you work through them with the school, on a
call if it helps. Each step has a button that opens where it is done:

1. **Profile and logo:** what learners read, and the logo.
2. **Branches:** students and admins belong to a branch.
3. **Admins (optional):** the people who add students at each branch.
4. **Livery:** upload it, preview it, publish it.
5. **Owner:** hand it over.

Below, **"Left for the school"**: its bank (with "Check the bank" when one
is waiting) and its students. The badge says **public** or **not public
yet**: a school is public only when it is active and has a logo, a tagline
or about text, and an open branch.

#### Profile, Branches and Team

`app/routes/console/school-profile.tsx`,
`app/routes/console/school-branches.tsx`,
`app/routes/console/school-team.tsx`. These are **the owner's own pages and
windows**, shown inside the console, so what you fill in is exactly what the
owner will see. The windows are described in Part 2 (Profile, Branches,
Team). Two differences while a school is in set-up:

- **Nobody is emailed.** Adding an admin, removing one or withdrawing an
  invite sends nothing; "Email again" is refused. Everyone hears at the
  hand-over.
- The owner can change all of it after the hand-over.

#### Students

`app/routes/console/school-students.tsx`. Every learner the school added,
with the same states the owner sees (paid until a date, pass ended, waiting
to join, invite expired): search by name or email, filter by branch and by
which students, a page at a time. **Read only.** A learner's "no thanks" is
not shown here either: to the school and the console it is still waiting.

#### Activity

`app/routes/console/school-activity.tsx`. Who did what in the school,
newest first: students added, moved, released; learners who paid, renewed
or left; team, branch, profile, price and bank changes; status changes.
Filter by what, branch and who, in the address. Staff read every row; the
owner reads the same on their dashboard. More: [the audit trail](../audit.md).

#### Branches side by side, and Reports

The Branches tab opens with the branches side by side, money included,
exactly as the owner sees them (below, Part 2). The **Reports** tab
(`app/routes/console/school-reports.tsx`) is the owner's Reports page: a
month, its money, print and CSV (the CSV is the school's own
`reports.csv`, which serves staff too).

#### Livery

`app/routes/console/school-livery.tsx`, `app/components/console/school-liveries.tsx`.

- **Upload livery** (`app/routes/console/school-livery-upload.tsx`): pick
  the livery folder the art pipeline made. The browser checks every part is
  there, fills in the label, colours and roof board from the folder, sends
  only the pictures storage does not have yet, and saves a **draft**. Nobody
  but staff sees a draft. A folder without `topboard.webp` is a livery for
  cars with no roof board (the form says so and asks nothing about one).
- **Preview** opens the board with the draft on it.
- **Publish**, **Retire**, **Delete**
  (`app/routes/console/school-livery-confirm.tsx`) each ask first. Publish
  makes it the school's one live livery (the old one retires); phones see it
  within a few minutes. Retire takes it off the board (plain cars until
  another is published). The live livery cannot be deleted.
- **Their cars** (owner, 2026-12-16), under the list: every board vehicle
  in one livery (the live one, else the newest; pick another with the
  select, `?livery=`), then its roof board, banner and posters. A car opens
  in 3D (`?car=`). It is the gallery the school sees on Your cars
  (`app/components/livery/fleet-gallery.tsx`), read from `loadSchool`'s
  `fleet`, so staff see drafts and retired ones too.

How a livery is made: [livery-generation.md](livery-generation.md) and
[media.md](media.md).

#### Payments

`app/routes/console/school-payments.tsx`,
`app/components/console/school-payments.tsx`.

- First, always (owner, 2026-12-17), "Right now": what Paystack has paid to
  the school's bank so far (with the last payout) and what Paystack owes it
  today (`money_now`, streamed by the frame; zeros before its first pass).

- Whether the school takes payments, its **code**, its **price** and the
  **bank** it is paid to, and what it earned.
- **Bank waiting for you.** When the owner sent a bank, call the school and
  compare it with their bank letter: Paystack cannot check a Kenyan account
  number. Then:
  - **Approve this bank** (`app/routes/console/school-bank-review.tsx`): it
    goes live, the old one is switched off at Paystack, and the owner is
    emailed.
  - **Turn it down**, with a reason the owner reads on their dashboard and
    in an email.
- **Change code** (`app/routes/console/school-code.tsx`): the code learners
  pay through. Links with the old code stop working.
- **Set the bank yourself** (`app/routes/console/school-bank.tsx`, **su
  only**): for a bank already checked with the school. It goes live at once,
  with no review.
- **DriveRush's deal** (owner, 2026-12-03): what DriveRush keeps of each
  pass (a percentage of the school's price), its term, whether the owner
  has read it and when it was emailed, a warning when the school's price is
  below the lowest price (only if the su raised it), and every deal before
  it.
- **Change deal** (`app/routes/console/school-deal.tsx`): a new deal, 10%
  to 50% of each pass, from today or a later day (never earlier), for some
  months, with a note the school reads. As you type, it shows what
  DriveRush and the school get at the school's price ("At the school's
  KES 700, DriveRush keeps KES 175 and the school KES 525, less Paystack's
  fee."). The owner is emailed the agreement; a school in set-up gets it at
  the hand-over.

You never set a school's **price**: that is its owner's.

#### Sponsorship

`app/routes/console/school-sponsorship.tsx`. The periods when the site names
the school among the board's driving schools (its logo in their row, and
"sponsor" on its page). Its cars show only to its own learners; free
learners see promotions.
**New sponsorship** (`app/routes/console/school-sponsorship-new.tsx`): from,
until (optional) and a note. "End" ends a running one today. A school's own
learners see its livery whether or not it sponsors.

#### What staff may not do

Staff help a school set up its structure. The school's learners, its price
and its bank are its own:

- **Students:** you cannot add, move, release or withdraw a student.
  The console shows them read only. The database refuses staff too: only the
  school's owner or one of its admins passes `private.can_manage_branch`.
- **The price:** only the owner (`school_set_pass_price`).
- **Sending the bank:** only the owner. You review it, or su sets one already
  checked.
- **The school's own dashboard:** staff never work at `/school/:schoolId`;
  it answers "This is the school's own dashboard" with a link back here.

The list of what staff may change is `STAFF_INTENTS` in
`app/lib/school/action.server.ts`: branches, branch details, admins and
their branches, invites, the profile and the logo.

### Payments: `/console/payments`

`app/routes/console/payments.tsx`, `app/components/console/payments-panel.tsx`.

- **Banks waiting for a check**, across every school. Staff also hear of
  each one on the bell and by email (the `bank_to_check` notification).
- **Totals** for this month and last: learners paid, DriveRush kept, the
  self-enrolment fees in it, schools earned, Paystack fees.
- **Every payment:** search by email, school or reference, filter by status,
  a page at a time. A payment that carried a self-enrolment fee says so.
- **Refund** (`app/routes/console/payment-refund.tsx`, **su only**): only on
  DriveRush's own passes, in full. Paystack sends the money back over a few
  days; the pass ends and the books record it when Paystack confirms. A pass
  bought through a school has no Refund: DriveRush never refunds a school's
  pass.

### Pricing: `/console/pricing` (su only)

`app/routes/console/pricing.tsx` (owner, 2026-12-06). The prices DriveRush
runs, every change a modal route over the page and a row in DriveRush's own
audit trail (`public.platform_audit_events`), shown at the foot of the page.
The rules are in [payments.md](payments.md#prices-the-su-runs-owner-2026-12-06).

- **Own passes:** the month pass and the three-month pass, each with its
  list price and the offer live now. **Change price**
  (`app/routes/console/pricing-price.tsx`, `admin_set_plan_price`).
- **Offers:** live, scheduled and ended. **New offer**
  (`app/routes/console/pricing-offer.tsx`, `admin_create_price_offer`): a
  pass, a price below its list price, a label ("Launch month") and Kenyan
  days, the last ending at midnight; one live or scheduled offer per pass.
  **Stop** (`app/routes/console/pricing-offer-stop.tsx`,
  `admin_stop_price_offer`). Never on a school's pass.
- **School pass terms** (`app/routes/console/pricing-terms.tsx`,
  `admin_set_school_pass_terms`): the self-enrolment fee and its Paystack
  cover, a new school's deal ("A new school's deal (% of each pass)", 10%
  to 50%), the lowest price a school may set (KES 100 to start), and a
  deal's months.

A school's own price is never set here: it is its owner's.

**Give free time** (su only) is on a learner's page,
`/console/learners/:userId` (`app/routes/console/learner-free-time.tsx`,
`admin_grant_time`): months and days on their own track, after what runs,
with a note. It is a pass with source `grant` (plan `staff_grant`).

### Free passes: `/console/free-passes` (su only)

`app/routes/console/free-passes.tsx` (owner, 2026-12-18): months of the
whole course emailed to people trying DriveRush before they bring schools
on. "Send a free pass" (`free-passes/new`) takes one email, a name, the
months (3 unless said) and who it is for; the list shows each one waiting,
expired, started (with the learner, and when their time ends) or
withdrawn, with "Email again" and "Withdraw"
(`free-passes/:inviteId/withdraw`). How it works:
[Free passes](payments.md#free-passes).

### Unit economics: `/console/economics` (su only)

`app/routes/console/unit-economics.tsx` (owner, 2026-12-10: "obsess over
our unit economics so we can properly grow"). Two kinds of customer, never
only blended: **learners** who buy DriveRush's own pass, and **driving
schools**, whose revenue is DriveRush's cut of their passes plus the KES 200
fee of learners who joined them by code. Tabs: Overview (both side by side),
Learners, Driving schools. Every figure has an "i" that says what it is, its
formula, this window's numbers plugged in and what good looks like
(`app/lib/console/unit-economics.ts`, `METRICS`).

- **The figures:** MRR (net revenue earned in a month, a pass spread over
  its days), ARR (MRR × 12, a run rate), ARPA, ACV, churn a month (learners:
  graduated, who passed the test or got ready, and lost; schools: logo and
  revenue churn, NRR), LTV (ARPA × gross margin × lifetime, capped), CAC
  (acquisition spend ÷ new paying accounts; none when no spend is typed in),
  payback, contribution and the quick ratio, each against the window before.
- **Ratios against targets** (`public.economics_targets`, "Edit targets"):
  LTV:CAC at least 6 (CAC at most a sixth of LTV), the ACV rule (CAC 50% to
  75% of ACV), payback (a learner a month, a school six), gross margin,
  quick ratio, NRR, lost churn. "What we can afford" says the most a
  customer may cost.
- **Where we bleed:** a waterfall from what learners paid to what DriveRush
  keeps, and the leaks (abandoned checkouts, refunds, lost renewals, offer
  passes, schools gone quiet). Then insights, 12-month trends, channels
  and cohorts (Learners), the school table and tiers (Driving schools), a
  what-if, and behaviour-only personas.
- **Filters** in the address: window (or a date range), channel, school,
  list or offer price, the renewal grace (7, 14, 30 days), the lifetime cap
  (12, 24, 36 months) and how shared spend is split.
- **Spend** is the su's: entries at any cadence (a day, a week, a month, a
  range) in categories they keep (`public.cost_categories`,
  `public.cost_entries`; `app/routes/console/economics-spend.tsx`,
  `economics-categories.tsx`, `economics-targets.tsx`). A window counts an
  entry by its days. Every change is a row in `platform_audit_events`.

The reads are `su_unit_economics`, `su_unit_economics_breakdown` and
`su_customer_personas` (`supabase/schemas/economics/`), su only.

### Finance: `/console/finance`

`app/routes/console/finance.tsx`. DriveRush's books, double-entry, on
accrual: a pass is earned over its days. Any staff member can read them;
only su changes them. Every tab can read DriveRush's own book (the default)
or a school's statement (choose the book). Every table downloads as CSV.
Above every tab, always (owner, 2026-12-17), "Right now": the book's
"Paid to our bank so far" (with the last payout) and "Paystack owes us
now", today's figures whatever tab or month is shown
(`money_now`, `app/components/ledger/money-now.tsx`).

| Tab        | File                                        | Shows                                                                                                        | su can                                    |
| ---------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| Overview   | `app/routes/console/finance-overview.tsx`   | the month: sold, earned, Paystack fees, refunds and chargebacks; still to give: unearned; what needs someone | nothing                                   |
| Journal    | `app/routes/console/finance-journal.tsx`    | every entry with its lines, newest first, filtered by book, kind, dates                                      | post an adjusting entry; reverse an entry |
| Accounts   | `app/routes/console/finance-accounts.tsx`   | one account's lines between two days, with the opening, running and closing balance                          | nothing                                   |
| Statements | `app/routes/console/finance-statements.tsx` | the trial balance and balance sheet on a day; the income statement for each month of the last year           | nothing                                   |
| Payouts    | `app/routes/console/finance-payouts.tsx`    | Paystack's payouts to DriveRush's bank and each school's, imported daily, checked against their sales        | nothing                                   |
| Months     | `app/routes/console/finance-periods.tsx`    | each accounting month, open or closed                                                                        | close a month that is over; reopen one    |

The windows:

- **Adjusting entry** (`app/routes/console/finance-adjust.tsx`): one book,
  one day, a debit account, a different credit account, an amount and why.
  A day inside a closed month is refused ("That month is closed").
- **Reverse** (`app/routes/console/finance-reverse.tsx`): the same lines on
  the other side, dated today, with a reason. An entry is reversed once; a
  reversal never.
- **Close or reopen a month** (`app/routes/console/finance-period.tsx`):
  with a reason the books keep ("Month end ..." is filled in for a close).
  Once closed, nothing can be dated inside that month.

Entries are never edited or deleted. The accounts and what each event posts
are in [payments.md](payments.md).

### Staff: `/console/staff` (su only)

`app/routes/console/staff.tsx`. Who holds a staff role, with **Revoke** on
each row. **Add staff** (`app/routes/console/staff-grant.tsx`): the email of
someone who already has a DriveRush account, and the role (admin or su).

## Part 2: the school dashboard

### Getting in

The owner and admins start at `/school` (`app/routes/school-home.tsx`).
Invitations come first, each with **Accept** and **Decline**: no one joins a
school's team without saying yes (owner, 2026-11-30), and signing up joins
nothing. Then the schools the person runs. With nothing to answer, `/school`
opens the school they used last (the `dr_school` cookie,
`app/lib/school/last-school.server.ts`, which only remembers: the dashboard
still checks membership); "All your schools" (`/school?all`) lists them.
The emails DriveRush sends link there. Sign in, or sign up, with the email
the school (or DriveRush) used.

Someone may run several schools. The **school switcher** in the top bar
(`app/components/school/school-switcher.tsx`) lists them with their unread
notifications, and the invitations waiting; the account menu lists them
too. The **bell** beside it is the person's notifications
([notifications](../notifications.md)).

- Someone with no place in the school sees **"Not your school"**.
- An admin of a school DriveRush is still setting up sees **"DriveRush is
  setting up ..."**: they can work once it is handed over, and are emailed
  then.
- A paused school (suspended or archived) shows a banner: everything can be
  read, nothing can change.

The frame is `app/routes/layouts/school-layout.tsx`; the menu is
`app/lib/school/nav.ts`.

### Owner and branch admin

| Page     | Owner                             | Branch admin                             |
| -------- | --------------------------------- | ---------------------------------------- |
| Overview | yes, with "Get your school ready" | yes, with "Leave this school"            |
| Students | every branch                      | every branch                             |
| Reports  | every branch, with the money      | every branch, no money                   |
| Activity | everything                        | what they did                            |
| Passes   | code, price, bank, earnings       | code and link, earnings for every branch |
| Money    | yes                               | no                                       |
| Team     | yes                               | read only                                |
| Branches | yes, with the money side by side  | read only, side by side without money    |
| Profile  | yes                               | no                                       |

An admin works in every branch of their school (owner, 2026-11-30). The
branch the owner assigned them is only their default: the add and move
forms start there (`defaultBranchId` in `app/lib/school/branches.ts`), and
the branch filters list it first as "(your branch)". An admin who opens an
owner's page by its address is told it is for the owner. The database holds
the same lines: an admin reads and changes the students of their own school,
never another's, and only while it is active.

### Overview: `/school/:schoolId`

`app/routes/school/overview.tsx`.

- **Get your school ready** (owner, until done), with a count such as "3 of
  5". Each step opens the window that does it:
  1. **Upload your logo.**
  2. **Describe your school:** a tagline and about text.
  3. **Add your first branch.**
  4. **Add your bank** (while passes are on sale).
  5. **Add your first students.**

  The school is on DriveRush's site and board once the first three are
  done. A step DriveRush did during set-up says so and offers "Check it".

- **Needs you:** invites that ran out (with "Send them again"), and when
  the school has no open branch, "Ask the school's owner to open one".
- **At a glance:** students enrolled with a pass running, with a pass,
  waiting to join, earned this month. Each opens the matching list.
- **New students** (owner, 2026-12-03): twelve weeks as bars, students who
  joined (paid your pass) and students whose pass ended or who left, with
  a line in words ("In 12 weeks, 34 students joined and 10 ended: your
  class grew by 24"). Tap or hover a week to read it.
- **Passes sold and earned** (the owner only): six months as bars, what
  learners paid and what the school kept after DriveRush's cut and
  Paystack's fee, with this month in words and a link to Money.
- **Your class this week**, **Top of the class**.
- **Newest students.**
- **Leave this school** (admins only): you stop seeing its students. The
  owner cannot leave; a school's owner changes only when DriveRush hands it
  over.

### Students: `/school/:schoolId/students`

`app/routes/school/students.tsx`, `app/components/school/students-panel.tsx`,
`app/components/school/roster.tsx`. The school's current students, in every
branch, in two tabs: Progress (the roster) and Manage. A learner shows as
**Waiting for them** or **Invite expired** until they pay, then **Paid
until** a date with their board progress, and **Pass ended (view only)**
once the pass runs out (their progress stays, as it was). Search by name or
email; filter by branch and by: everyone, paid now, pass ended, waiting to
join, invite expired. The roster also filters by how they came: **Joined by
themselves** (found the school on DriveRush and paid, no invite) or
**Invited by the school**, and says who added each one. Its CSV has both. A
self-joined student's page has **Enrol as your student** (owner, 2026-12-05):
it ends the self-enrolment fee on their next pass, and the roster then says
**Enrolled by you**. The console's school Students tab says how each came.

**Current and past students** (owner, 2026-11-30). A student stays on these
lists until 30 days after their pass ended, or 30 days after their invite
lapsed. After that they are **Past students**: the roster's "Students"
filter (`when=past`), linked from the foot of the Manage tab. The rule is
`private.link_is_current`; see [reference](reference.md#32-student-link-status-and-end-reason).

A student's page (`app/routes/school/student.tsx`) shows their practice and
their history: everything done about them, by whom.

| Button          | Window                                        | Does                                                                                                     |
| --------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Add student** | `app/routes/school/student-add.tsx`           | an email and a branch (an admin's own first); they are emailed a link to your pass and join by paying it |
| **Add many**    | `app/routes/school/students-add-many.tsx`     | paste emails or pick a CSV, up to 200 to one branch; the window lists each one: invited, or why not      |
| **Move**        | `app/routes/school/student-change.tsx` (move) | to another open branch of the school                                                                     |
| **Release**     | same (release)                                | you stop seeing them now; they are emailed and keep their pass until it ends                             |
| **Withdraw**    | same (withdraw)                               | takes back an invite they have not taken up; they are emailed                                            |
| **Email again** | none (one tap)                                | sends a waiting invite again and makes it last 7 more days                                               |

Rules worth knowing:

- **Adding is an invite; joining is paying** (owner, 2026-11-30). You never
  learn whether an email has an account. The learner joins by paying your
  pass, and you see their progress only from then on.
- **You see only your pass.** A learner may also have their own pass or
  another school's. You see their progress on your pass alone, never the
  others, nor which one they are playing.
- **No thanks stays theirs.** A learner who says no is not shown to you as
  such: the invite stays waiting until it lapses, and "Email again" sends
  them nothing.
- **An invite lasts 7 days.** "Email again" renews it, at most 5 times and
  at least 10 minutes apart ("Wait 10 minutes"). After 5, withdraw it and
  add them again.
- **When their pass ends** they stay on your list, marked "Pass ended (view
  only)", until they renew it, you release them or they leave.
- Adding someone who has already joined is refused. A school can invite up
  to 500 new students a day.

### Reports: `/school/:schoolId/reports`

`app/routes/school/reports.tsx`, `app/components/school/report-view.tsx`
(owner, 2026-12-03: most schools keep no records). In the menu under
Learners, for the owner and admins. Pick a **Month** (this one and the
eleven before, kept in the address as `?month=YYYY-MM`). The report, in
plain words:

- **The month in a sentence:** "In November 2026, 8 of your 16 students
  practised, for 8 h 33 min in all. 8 new students joined."
- **The month in figures**, each with what it means: students (a pass ran
  in the month), new students, practised, practice time, ready for the
  test (80% readiness by the month's end), theory lessons finished, road
  tests passed, passes sold.
- **Money** (the owner only): what learners paid, Paystack's fees, what
  you earned.
- **Top learners:** the five who gained the most points in the month,
  then the readiest. **Who needs help:** five students whose pass still
  runs who are stuck on a level or practised under an hour. Each opens the
  student.
- **Branch by branch** (more than one branch).

**Print** prints only the report (`app/components/school/report.css`).
**Download CSV** (`reports.csv?month=`,
`app/routes/school/reports-export.ts`) is the same month for a
spreadsheet, the money rows only for the owner. Read: `school_report`.

### Activity: `/school/:schoolId/activity`

`app/routes/school/activity.tsx`, `app/components/school/activity-list.tsx`.
Who did what in the school, newest first, filtered by what, branch and who.
The owner reads everything; an admin reads what they did themselves (a
student's whole history is on the student's page). Nothing here can be
changed or removed, by anyone. More: [the audit trail](../audit.md).

### Theory: `/school/:schoolId/theory`

`app/routes/school/theory.tsx`, `app/components/school/theory-board.tsx`
(owner, 2026-12-03). Every theory lesson across the school's current
students: how many began and finished it, their mean best and first-go
scores, the goes it took (learners can redo a lesson to beat their score),
and the steps the class finds hardest; a lesson opens step by step
(`?lesson=`). Owners and admins; staff read the same on the console
school's Theory tab. Reads: `school_theory_overview`,
`school_theory_lesson` (`app/database/schools/theory.ts`).

### Passes: `/school/:schoolId/passes`

`app/routes/school/passes.tsx`, `app/components/school/pass-panel.tsx`.

- **Your code and link** (once the bank is live): the code learners pay
  through and a link to hand out, with "Copy link" and "Share on WhatsApp".
  What learners pay, what you earn from each pass (less Paystack's fee) and
  what DriveRush keeps ("KES 175 (25%)").
- **Change price** (owner, `app/routes/school/pass-price.tsx`): any price
  from KES 100, the same lowest price for every school, with no ceiling. As
  the owner types it shows what they earn and what DriveRush keeps
  (its percentage of that price). New payments use it.
- **Your bank** (owner, `app/routes/school/pass-bank.tsx`): bank, account
  number, account name, "Send to DriveRush". DriveRush calls you to check it
  ("DriveRush is checking"), then approves it or tells you why not. While a
  change waits, the bank already being paid keeps being paid. One bank waits
  at a time.
- **Your deal with DriveRush:** what it keeps of each pass and until when,
  with "Read the agreement". A warning shows if your price is below the
  lowest price (only when DriveRush raised it).
- **Earnings:** every pass paid through the school, every branch (admins
  too). Paystack pays the school's share to its bank itself, about two
  working days after each payment; there is no balance to withdraw.

### Agreement: `/school/:schoolId/agreement`

`app/routes/school/agreement.tsx` (owner and admins; in the owner's menu,
with a dot until they accept it). The deal with DriveRush in plain words
(the same as the email and the PDF), a new deal set to start later, every
deal before it, **I accept** (the owner only, once; until then the school
takes no new students and every dashboard page says so), **Print** (only
the deal goes to paper) and **Download PDF** (`agreement.pdf`,
`app/routes/school/agreement-pdf.ts`).

Until DriveRush opens passes, the page says so and the code starts working
on that day.

### Money: `/school/:schoolId/money` (owner only)

`app/routes/school/money.tsx`. The school's statement with DriveRush and
Paystack, a month at a time: what Paystack owed the school when the month
began; each pass sold (what the learner paid, DriveRush's fee, Paystack's
fee, what is the school's); each payout to the school's bank; any pass
reversed; what Paystack owes at the month's end; totals per branch; a CSV.

### Team: `/school/:schoolId/team` (owner; admins read)

`app/routes/school/team.tsx`, `app/components/school/team-list.tsx`. The
owner, the admins with their default branches, invites waiting for an
answer, and invites **Declined** in the last 30 days. Search, and filter by
branch and role. At most 50 admins, waiting invites included. Admins see
the owner and the admins, with no buttons and no invites.

| Button              | Window                                          | Does                                                                                          |
| ------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------- |
| **Add admin**       | `app/routes/school/admin-add.tsx`               | an email and their default branch; they are emailed an invitation to accept                   |
| **Change branches** | `app/routes/school/admin-change.tsx` (branches) | their default branches                                                                        |
| **Remove**          | same (remove)                                   | they stop working for the school; they are emailed                                            |
| **Withdraw**        | `app/routes/school/invite-withdraw.tsx`         | takes back an invite; they are told if it was ever sent                                       |
| **Email again**     | none (one tap)                                  | sends a waiting invite again (same limits as students); they still join only when they accept |

### Branches: `/school/:schoolId/branches` (owner; admins read)

`app/routes/school/branches.tsx`, `app/components/school/branch-list.tsx`.
**Branches side by side** first (owner, 2026-12-03;
`app/components/school/branch-compare.tsx`): one row a branch, its
current students, who practised this week, average readiness, average
theory score, ready for the test, passes sold in the last 30 days and (the
owner only) what the school earned from them. Tap a column to put the best
branch first (kept in the address, `?bsort=`); the best figure in each
column is green, and what each column means is written under the table.
Read: `school_branch_compare`. Then every branch with its admins and
students, searched and filtered open or closed.

Admins see the list with no buttons.

- **Add branch** (`app/routes/school/branch-add.tsx`): a name and a town.
- **Edit** (`app/routes/school/branch-edit.tsx`): rename it, change its town,
  close or reopen it. A closed branch takes no new students.

### Your cars: `/school/:schoolId/cars` (owner and admins)

`app/routes/school/cars.tsx` (owner, 2026-12-16). The school's live livery
on the board: every vehicle a learner can drive, pictured in it (a car
opens in 3D, `?car=`), then the roof board and the classroom's banner and
posters. With no live livery it says DriveRush is making it. It changes
nothing: DriveRush makes and publishes liveries.

Read: the frame's `fleet` (`getSchoolFleet`, streamed). Row level security
hands a school only its live livery; drafts stay DriveRush's. Help guide:
`app/help/your-cars-on-the-board.mdx`.

### Profile: `/school/:schoolId/profile` (owner)

`app/routes/school/profile.tsx`, `app/components/school/profile-panel.tsx`.
What learners read about the school on its public page
(`/driving-schools-kenya/<slug>`), the logos, and each branch's details.

- **Edit profile** (`app/routes/school/profile-edit.tsx`): tagline, about,
  phone, WhatsApp, email, website, social links, brand colours.
- **Logo** and **white logo** (`app/routes/school/profile-logo.tsx`): WebP,
  PNG or JPEG, at most 5 MB; the server resizes it.
- **A branch's details** (`app/routes/school/profile-branch.tsx`): address,
  map pin, phone and opening hours. Branches with a pin show on a map above
  the branch list on the public page.

The public page shows an edit within about five minutes. More on profiles
and pictures: [media.md](media.md).

## Part 3: the learner's side

### `/account/schools`

`app/routes/account-schools.tsx`, `app/components/account/my-school.tsx`.
Where a school's invite email leads, and the same rows as the account menu.

- **Waiting for you:** each school that added you, with **Join** and **No
  thanks**. Join opens that school's pass at `/pass?invite=`: you join by
  paying it, and the school sees your board progress from then on. No
  thanks is private: the school is not told.
- **Signing up with the email a school used** joins nothing by itself; the
  invite waits on your account.
- **Several schools:** you may join more than one. Each pass has its own
  board progress.
- **Your passes** (`MyPasses`, `app/components/account/my-passes.tsx`): your
  own and one per school, each with when it ends, and which one you are
  playing. Choosing another brings its progress and its school's cars. A
  pass that ended opens view only.
- **With a school:** its name and branch, and **Leave**. The school stops
  seeing your progress; your pass goes on until it ends.

Not signed in, the page asks you to sign in or sign up with the email your
school added.

### `/pass`

`app/routes/pass.tsx`, back from Paystack at `app/routes/pass-done.tsx`.
A calendar month of the full course (every board level, theory chapter and
sign round the free part leaves out; owner, 2026-12-06):

- **On your own** (first on the page): a month (KES 1,200 list) or three
  months. While the su runs an offer, its price shows large with the list
  price struck out, the offer's name and the days left.
- **Through a school:** a month at its own price, never discounted, for the
  invite you opened (`/pass?invite=`, which shows only that school's pass),
  another school waiting for you, a school you are with (to renew), or the
  school whose code you typed or whose link you followed
  (`/pass?code=HELTZ`). "I go to a driving school" is a collapsed card: ask
  your school to add you (no fee), or search for it; a picked school's card
  shows the total with the KES 200 self-enrolment fee. Only a school that
  is on DriveRush's site and takes payments is offered.
- **Rejoin:** a school you left, or that released you, can invite you back
  while your pass with it still runs; you rejoin with no payment.

With a pass already running, the page says so first: a pass on another
track (a school, while you are on your own pass) is a second one, with its
own month and its own progress, starting from where you are now. One pass
at a time on a track: where one runs, the page says "runs to <date>, you can
renew from that day" instead of a Pay button.

You pay on Paystack (M-PESA or card) and come back to "You have the full
course", or a note that the M-PESA prompt is still waiting, or that it did
not go through. The new pass is the one you play. How the money is split:
[payments.md](payments.md).

## For developers: where each page lives

| Page                       | Route file                                                                 | Data                                                                                  |
| -------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Console frame              | `app/routes/layouts/console-layout.tsx`                                    | `consoleGateMiddleware`, the banks badge                                              |
| One school in the console  | `app/routes/console/school.tsx`                                            | `getConsoleSchool`, `loadSchool` (as staff), `useConsoleSchool()`                     |
| Console changes            | every console route's action                                               | `consoleAction` (`app/lib/console/action.server.ts`)                                  |
| School dashboard frame     | `app/routes/layouts/school-layout.tsx`                                     | `loadSchool` (`app/lib/school/load.server.ts`), `useSchool()`                         |
| School dashboard changes   | every school route's action                                                | `schoolAction` (`app/lib/school/action.server.ts`)                                    |
| Windows                    | the child routes in `app/routes.ts`                                        | `ModalForm`, `ConfirmModal`, `RouteModal` (`app/components/console/route-modal.tsx`)  |
| Live updates               | both frames                                                                | `useLiveRevalidate` (`app/lib/realtime/use-live-revalidate.ts`)                       |
| `/school` and the switcher | `app/routes/school-home.tsx`, `app/components/school/school-switcher.tsx`  | `my_schools()`, `my_member_invites()`; `/api/me/places`                               |
| Activity                   | `app/routes/school/activity.tsx`, `app/routes/console/school-activity.tsx` | `school_activity` (`app/database/schools/activity.ts`)                                |
| Overview trends            | `app/components/school/school-trends.tsx`                                  | `school_enrolment_weeks`, `school_revenue_months` (`app/database/schools/reports.ts`) |
| Branches side by side      | `app/components/school/branch-compare.tsx`                                 | `school_branch_compare`                                                               |
| A school's cars            | `app/routes/school/cars.tsx`, `app/components/livery/fleet-gallery.tsx`    | `getSchoolFleet`, `listFleet` (`app/database/schools/fleet.ts`)                       |
| Reports and their CSV      | `app/routes/school/reports.tsx`, `app/routes/school/reports-export.ts`     | `school_report`; `reportCsv` (`app/lib/school/report.ts`)                             |
| Growth                     | `app/routes/console/growth.tsx`                                            | `admin_conversion`, `admin_revenue_months` (`app/database/console/growth.ts`)         |
| Pricing                    | `app/routes/console/pricing.tsx`                                           | `pass_prices`, `public.price_offers`, `public.platform_audit_events`                  |
| Unit economics             | `app/routes/console/unit-economics.tsx`                                    | `su_unit_economics`, `public.cost_entries`, `public.economics_targets`                |
| The bell                   | `app/components/notifications/notification-bell.tsx`                       | `/api/me/notifications` (`app/routes/api/me.notifications.ts`)                        |
| A learner's schools        | `app/routes/account-schools.tsx`                                           | `/api/me/school-invites` (`app/routes/api/me.school-invites.ts`)                      |
| A learner's passes         | `app/components/account/my-passes.tsx`                                     | `my_tracks()`; choosing posts to `/api/me/tracks` (`app/routes/api/me.tracks.ts`)     |

The rules of who may do what are in
[../database-access.md](../database-access.md); the form and modal patterns
in [../forms-and-data.md](../forms-and-data.md) and [../ui.md](../ui.md).
