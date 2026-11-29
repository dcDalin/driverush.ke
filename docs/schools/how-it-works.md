# How the schools platform works

**Audience: developers.** One driving school followed from nothing to money,
naming every file and function on the way, with a worked example. Read
[overview.md](overview.md) first; keep [reference.md](reference.md) open for
tables, statuses and refusal codes. Money and pictures have their own pages,
[payments.md](payments.md) and [media.md](media.md): this page points at them
rather than repeating them.

## 1. The shape

```
console (staff) ──consoleAction──▶ admin_create_school (status setup)
                                   school_create_branch, school_add_admin (held), livery draft
                ──hand-over──────▶ admin_hand_over_school ─▶ emailHeldInvites, tellOwner
dashboard (owner) ──schoolAction─▶ school_update_profile, school_set_logo, school_request_bank
console (staff) ──review-bank────▶ admin_review_bank ─▶ public once private.is_active_school
dashboard (admin) ──add-student──▶ school_add_student (pending link) ─▶ tellStudent
learner ──/account/schools───────▶ learner_accept_school_link (a month starts)
learner ──/pass──────────────────▶ start_pass_checkout ─▶ Paystack (split) ─▶ settle_payment
                                   ─▶ ledger_post_sale, ledger_open_schedule (triggers)
/api/cron/nightly ───────────────▶ links_ending_soon, ledger_record_settlement, ledger_recognise
any write ─▶ broadcast_school_change ─▶ school:<id>, console ─▶ useLiveRevalidate
```

- **The database decides.** Every change is one `security definer` function
  under `supabase/schemas/` that checks the caller itself (`private.is_staff`,
  `private.can_manage_school`, `private.can_manage_branch`,
  `private.owns_open_school`). The app's checks are there to give a good
  message first, never as the only gate.
- **One typed function per call.** Routes never call `supabase.rpc`; they call
  `app/database/` (`app/database/schools/mutations.ts`,
  `app/database/console/mutations.ts`, `app/database/billing/school.ts`, ...).
  Reads throw, writes return a `Result` (see
  [../forms-and-data.md](../forms-and-data.md)).
- **Two action handlers.** Every school dashboard route hands its form to
  `schoolAction` (`app/lib/school/action.server.ts`); every console route
  hands it to `consoleAction` (`app/lib/console/action.server.ts`). Each
  validates the intent with its zod schema (`app/schemas/school.ts`,
  `app/schemas/console.ts`, `app/schemas/billing.ts`, `app/schemas/ledger.ts`)
  and calls one data function.
- **Emails after the answer.** Every email goes through
  `app/lib/email/notify.server.ts` inside `afterResponse`
  (`app/lib/server/after-response.server.ts`). A failed email never undoes the
  change.

## 2. A running example

The full demo seed (`npm run db:seed`, `seed/README.md`) has **Upendo Driving
School**: created by DriveRush with no owner, still in `setup`. Staff have
written its tagline and about text and added two branches (Ruiru and Juja,
both in Kiambu) and two admins, one per branch, whose invites are held. It
has no logo and no livery. We follow it from there, with
admin@driverush.test as the staff member.

## 3. Staff create and set up the school

### Creating it

`/console/schools/new` (`app/routes/console/school-new.tsx`), a modal over the
list, posts `create-school` with a name, a short name (the slug) and an
optional owner's email (`CreateSchoolSchema`). `consoleAction` calls
`createSchool` (`app/database/console/mutations.ts`), which is
`admin_create_school` (`supabase/schemas/schools/functions/admin_schools.sql`):

- **No email:** the school is created in `setup`. It is hidden from
  learners, the board and the site; nobody is emailed. This is Upendo.
- **An email:** the school is `active` at once, and `private.set_school_owner`
  makes the account with that confirmed email its owner, or leaves an owner
  invite in `school_member_invites` until they sign up. `tellOwner` emails
  them.

Either way the action redirects to `/console/schools/:schoolId`.

### The school's page in the console

`app/routes/console/school.tsx` is a layout route. Its loader opens with
`getRequestClient` and `consoleGate` (`app/lib/console/gate.server.ts`), then
reads two things at once:

- `getConsoleSchool` (`app/database/console/queries.ts`): the school, its
  owner or invited owner, its payment settings and a `setup` summary (logo,
  profile, branch count, livery state, payments state, `ready`);
- `loadSchool(context, schoolId, { asStaff: true })`
  (`app/lib/school/load.server.ts`): the school exactly as its owner sees it,
  with branches, team, invites and students.

It puts the second in a `SchoolScopeProvider`
(`app/lib/school/use-school.tsx`), so the owner's own pages and modals (the
profile, branch and team ones under `app/routes/school/`) are mounted again
under the console with ids like `console-branch-add` in `app/routes.ts`, and
their links stay in the console (`useSchoolPath`).

The first tab, Set-up (`app/routes/console/school-setup.tsx`), draws
`SetupChecklist` (`app/components/console/school-setup.tsx`): five steps in
the order a staff member works through them on a call with the school.

### Profile and logo

- **Profile:** the Profile tab's "Edit" opens
  `app/routes/school/profile-edit.tsx`. It posts `update-profile`, which
  `schoolAction` allows staff (it is in `STAFF_INTENTS`) and sends to
  `updateProfile`, that is `school_update_profile`
  (`supabase/schemas/schools/functions/school_profiles.sql`; owner or staff).
- **Logo:** `app/routes/school/profile-logo.tsx` posts `upload-logo` as a
  multipart form. `schoolAction` checks the honeypot and `UploadLogoSchema`,
  then `uploadSchoolLogo` (`app/database/schools/logo.server.ts`) resizes it
  with sharp, stores it in the `school-media` bucket under a content name and
  records it with `school_set_logo`. Details: [media.md](media.md).

For Upendo the profile step reads "No logo yet": the tagline is there, the
logo is not.

### Branches and admins

- **Branches:** `app/routes/school/branch-add.tsx` (`add-branch`,
  `school_create_branch`) and `app/routes/school/branch-edit.tsx`
  (`update-branch`, `school_update_branch`), both in
  `supabase/schemas/schools/functions/school_branches.sql`, guarded by
  `private.can_manage_school` (staff, or the owner of an active school).
  A branch's address, map pin, phone and hours are a separate modal,
  `app/routes/school/profile-branch.tsx` (`update-branch-details`,
  `school_update_branch_details`).
- **Admins:** `app/routes/school/admin-add.tsx` posts `add-admin` with an
  email and branches. `school_add_admin`
  (`supabase/schemas/schools/functions/school_admins.sql`) returns `added`
  (a confirmed account has that email: a membership at once, tied to the
  branches in `school_member_branches`), `invited` (a row in
  `school_member_invites`, taken up at sign-up) or `updated` (an admin
  already; branches replaced). At most 50 admins per school, pending invites
  included (`private.assert_admin_room`, triggers in
  `supabase/schemas/schools/triggers/school_triggers.sql`).
- **Held while in set-up.** `schoolAction` reads the school's status first
  (`inSetup`). While it is `setup`, `add-admin`, `remove-admin` and
  "withdraw invite" send no email, and `resend-invite` is refused ("Nothing
  is sent while the school is being set up"). Upendo's two admins are in
  exactly this state.
- **Never students, the price or the bank.** `STAFF_INTENTS` in
  `app/lib/school/action.server.ts` lists the ten intents staff may send.
  Any other intent from staff is answered 403 ("Students, the price and the
  bank are for the school to change."). The database holds the same line:
  `private.can_manage_branch` (`supabase/schemas/schools/functions/school_access.sql`)
  is the owner or a branch's admin of an active school and never staff, and
  `school_set_pass_price` checks `private.owns_open_school`.

### Livery and sponsorship

- **Upload:** `app/routes/console/school-livery-upload.tsx`. In the staff
  member's browser, `app/lib/console/livery-upload.ts` checks the folder the
  art pipeline made against `planLivery` (`app/lib/board/livery-files.ts`),
  names each file by its content, uploads only what the bucket lacks
  (`uploadSchoolMedia`, `app/database/storage/school-media.ts`) and then posts
  `save-livery-draft`. `createLiveryDraft` inserts a `draft` row in
  `school_liveries`.
- **Preview, publish, retire, delete:**
  `app/routes/console/school-livery-confirm.tsx` posts `publish-livery`,
  `retire-livery` or `delete-livery`. `admin_publish_livery`
  (`supabase/schemas/schools/functions/school_liveries.sql`) retires the
  school's other live livery and makes this one live: one live livery per
  school. Preview opens the board with the draft
  (`/model-town-board/play?livery=<id>`, read through
  `admin_livery_draft_get`).
- **Sponsorship:** `app/routes/console/school-sponsorship-new.tsx` posts
  `set-sponsorship` (from, until, note; `SetSponsorshipSchema`), which is
  `admin_set_sponsorship`. A sponsoring school's cars take turns for guests
  and learners without a school.

The art pipeline and the publishing script (`npm run livery:publish`) are in
[media.md](media.md).

### The hand-over

`app/routes/console/school-hand-over.tsx` posts `hand-over` with the owner's
email and, for a school that already has an owner, "keep the old owner as an
admin of every branch" (`HandOverSchema`). In `consoleAction`:

1. `getConsoleSchool` reads the school before the change (its status and
   set-up summary).
2. `handOverSchool` calls `admin_hand_over_school`
   (`supabase/schemas/schools/functions/admin_schools.sql`): under a row lock
   it sets the owner through `private.set_school_owner` (`added` or
   `invited`), and if the school was in `setup` it makes it `active` and
   renews every pending admin invite to 30 days from now (set-up may have
   taken longer than an invite lasts).
3. After the answer: on a first hand-over, `emailHeldInvites`
   (`app/lib/school/action.server.ts`) emails every admin and admin invite
   staff added during set-up, each with their branch names (`tellAdmin`).
   Then `tellOwner` sends "You now run Upendo Driving School on DriveRush"
   with two lists built by `handOverLists`: what DriveRush did (its profile,
   2 branches, 2 admins) and what is left (its logo, its bank, its students).

The status modal (`app/routes/console/school-status.tsx`, `set-status`) cannot
do this: `admin_set_school_status` refuses `setup` as a target
(`invalid_status`) and refuses any change to a school still in `setup`
(`hand_over_first`). A school leaves set-up only by its hand-over.

While a school is in `setup`, its admins who open `/school/:schoolId` see
"DriveRush is setting up Upendo Driving School" (`loadSchool` returns
`setting-up`).

## 4. The owner gets the school ready

### Signing in

The owner email's button leads to `/school` (`app/routes/school-home.tsx`).
They sign up with that email; on confirmation the trigger on `auth.users`
runs `private.match_pending_invites`
(`supabase/schemas/profiles/functions/match_pending_invites.sql`), whose
`private.accept_member_invites` turns the owner invite into an `owner` row in
`school_members` (an owner invite replaces the current owner,
`private.step_down_owner`). `/school` sends a person with one school straight
to `/school/:schoolId`, and lists several.

### The dashboard frame

`app/routes/layouts/school-layout.tsx` opens with `getRequestClient` and
calls `loadSchool` once. It answers one of: `signed-out`, `not-member`,
`staff` (staff are sent to the console instead), `setting-up`, or `ok` with
everything the pages need: the school, the caller's `role`, `canManage`
(owner, or staff in the console), branches, team, invites, students with a
progress summary (`getSchoolDashboard`, `app/database/schools/dashboard.ts`),
the profile and logos (owner only), the pass set-up (`getSchoolPassInfo`),
the bank list, and earnings as a promise the pages draw with `<Await>`.

A paused school (`suspended`, `archived`) still loads, with a banner, and
`schoolAction` refuses every change ("This school is paused"); the database
refuses too, through `private.owns_open_school`.

### "Get your school ready"

`app/routes/school/overview.tsx` shows the list while the owner has steps
left: logo, profile, first branch, bank (only when payments are on), first
students. Each step links to the modal that does it, and a step staff did
says so ("Added by DriveRush. Check it is the right one."), judged by
whether the profile or branch was saved before the owner joined the school.

The first three steps are the readiness rule:

- `private.is_active_school` (`supabase/schemas/schools/functions/school_access.sql`):
  the school is `active`, its `school_profiles` row has a logo and a tagline
  or about text, and it has at least one open branch.
- `schoolReadiness` (`app/database/schools/readiness.ts`) says the same to the
  owner's list and the console's checklist. Keep the two in step.

Row level security on `school_profiles` and `school_liveries` uses
`private.is_active_school`, and `board_schools()` returns only such schools.
So a school is public (its page, the guide's list, its cars on the board) the
moment its owner uploads the logo, with no deploy. For Upendo, the logo is
the one step missing.

### The bank, the code and the price

The order is bank first, then price:

1. **The owner sends the bank** from `/school/:schoolId/passes/bank`
   (`app/routes/school/pass-bank.tsx`, `request-bank`, `RequestBankSchema`).
   `schoolAction` checks the caller owns the school (`canManageSchool`),
   refuses a second bank while one waits (`bankWaiting`), makes a Paystack
   subaccount (`makeSubaccount`, `app/lib/payments/subaccounts.server.ts`) and
   records it with the service role through `requestSchoolBank`
   (`app/database/billing/bank.server.ts`), which is `school_request_bank`
   (`supabase/schemas/billing/functions/school_passes.sql`). The first
   request also creates the school's `school_payment_settings` row: a code
   made from the slug (`private.new_pass_code`: its first ten letters and digits, so UPENDODRIV) and a starting
   price. `tellStaffBankRequested` emails `STAFF_ALERT_EMAIL`.
2. **Staff approve it** on the school's Payments tab
   (`app/routes/console/school-bank-review.tsx`, `review-bank`):
   `reviewBank` is `admin_review_bank`, which makes the waiting subaccount
   live (or clears it with a note the owner reads) and returns the one to
   switch off on Paystack (`switchOffSubaccount`). `tellBankDecision` emails
   the owner.
3. **The owner checks the price** at `/school/:schoolId/passes/price`
   (`app/routes/school/pass-price.tsx`, `set-pass-price`): `setPassPrice` is
   `school_set_pass_price`, owner only, at least `private.school_min_price()`
   with no real ceiling. Before step 1 it answers `payments_not_set_up`.

The amounts, the split and why staff call the school before approving are in
[payments.md](payments.md).

## 5. A branch admin adds a learner

### The invite

An admin of Ruiru opens `/school/:schoolId/students/add`
(`app/routes/school/student-add.tsx`): an email and one of their open
branches. `schoolAction` validates `AddStudentSchema` and calls `addStudent`,
that is `school_add_student`
(`supabase/schemas/students/functions/school_students.sql`):

- `private.can_manage_branch`: the owner, or an admin tied to that branch, of
  an active school. Never staff.
- The branch must be open and the school active.
- Already open with this school: a running month is refused
  (`already_linked`); a waiting invite is sent again within the limits below.
- At most `private.student_invite_daily_cap()` new invites a school a Nairobi
  day (`supabase/schemas/_private/limits.sql`).
- Otherwise a `pending` row in `school_student_links` with the email and no
  account. **Always an invite**: the school is never told whether the email
  has an account, and sees no progress until the learner says yes.

After the answer, `emailStudent` reads the link back and `tellStudent` sends
"Upendo Driving School added you on DriveRush" with a link to
`/account/schools`. "Add many" (`app/routes/school/students-add-many.tsx`,
`add-students`) sends up to 200 emails to `school_add_students`, which runs
each one through `school_add_student` and answers one row per email
(invited, or why not).

### Expiry and "Email again"

`supabase/schemas/students/functions/invite_resend.sql`:

- A waiting student link (and an owner or admin invite) lapses 30 days after
  it was last sent. It stays `pending` but nothing takes it up, offers it or
  counts it.
- "Email again" (`resend-student`, `school_resend_student_invite`) renews it
  for 30 days, at most 5 sends, at least 10 minutes apart
  (`private.invite_resend`: `resend_too_soon`, `resend_limit`). After 5,
  withdraw it and add the person again.
- The same rules hold for admin invites (`resend-invite`,
  `school_resend_member_invite`). If the person has signed up since, they
  join at once and the email says "added".

### The learner says yes

Two ways, both in the database:

- **They sign up with that email.** `private.match_pending_invites` starts
  the link at once if it is their only waiting school and they have no
  current one (`private.activate_link`: `active`, a month from now). With two
  or more waiting, nothing starts: they choose.
- **They already have an account.** `/account/schools`
  (`app/routes/account-schools.tsx`) draws `MySchool`
  (`app/components/account/my-school.tsx`), which reads and posts to
  `/api/me/school-invites` (`app/routes/api/me.school-invites.ts`). "Join" is
  `acceptSchoolInvite` (`app/database/learner/school-invites.ts`), that is
  `learner_accept_school_link`
  (`supabase/schemas/students/functions/learner_links.sql`): the link must be
  for the caller's confirmed email, still pending and not lapsed, from an
  active school. A current link with another school ends (`switched`), then
  this one starts. "No thanks" is `learner_decline_school_link`.

A learner has one current link at a time (`private.current_link_id`). The
waiting list comes from `my_school_invites`
(`supabase/schemas/students/functions/student_months.sql`).

### The school's cars on the board

`my_entitlement()` (`supabase/schemas/billing/functions/my_entitlement.sql`)
answers `tier: school` with the school's slug while the link runs and the
school is active. In the browser, `useEntitlement` and `liveryRule`
(`app/lib/auth/entitlement.ts`) turn that into "this school's livery"; for
everyone else, "the sponsor schools take turns". The board finds the livery
in the `board_schools()` manifest (`app/lib/board/school-catalog.ts`, cached
on the server by `app/lib/board/school-catalog.server.ts`). A school link
opens no locked content by itself: `hasFullAccess` asks only whether a pass
runs.

## 6. The learner buys a pass through the school

1. **`/pass`** (`app/routes/pass.tsx`). The offers come from `my_pass_offers`
   (`listMyPassOffers`, `app/database/billing/checkout.ts`): on their own
   (KES 1,000), through their school (its price), through a school whose
   code they typed (`/pass?code=UPENDODRIV`, the link the Passes page hands out),
   and 30 more days for someone who has had a pass.
2. **The checkout starts in the database.** The action calls `beginCheckout`
   (`app/lib/payments/pass-flow.server.ts`), whose `startPassCheckout` is
   `start_pass_checkout` (`supabase/schemas/billing/functions/passes.sql`): a
   `pending` row in `payments` with the amount, DriveRush's share and the
   school's share fixed here, never by the browser. A try of the last 30
   minutes still waiting is answered again; otherwise a new `dr_` reference,
   at most `private.checkout_hourly_cap()` an hour.
3. **Paystack with the split.** `initializeTransaction`
   (`app/lib/payments/paystack.server.ts`) sends the school's subaccount,
   `transaction_charge` (DriveRush's share, KES 300) and
   `bearer: "subaccount"`, so Paystack's fee comes out of the school's share.
   The learner pays by M-PESA or card on Paystack's page.
4. **Settling.** Paystack calls `/api/webhooks/paystack`
   (`app/routes/api/webhooks.paystack.ts`; the gate is the signature,
   `readSignedPaystackEvent` in `app/lib/payments/webhook.server.ts`) and
   sends the learner back to `/pass/done` (`app/routes/pass-done.tsx`). Both
   call `confirmPayment`, which asks Paystack (`verifyTransaction`) and then
   `settlePayment` (`app/database/billing/settle.server.ts`), that is
   `settle_payment`. It is idempotent, so whichever comes first wins. It
   marks the payment `succeeded`, adds a 60-day pass in
   `learner_subscriptions` (back to back after any pass still running) and,
   for a school pass, keeps the learner's link with that school open at
   least as long as the pass.
5. **The books post themselves** in the same transaction: the trigger
   `payments_post_to_ledger`
   (`supabase/schemas/ledger/triggers/ledger_triggers.sql`) runs
   `private.ledger_post_sale` (`supabase/schemas/ledger/functions/ledger_postings.sql`),
   which books DriveRush's share as unearned revenue in DriveRush's book and
   the whole sale in the school's statement; the trigger on
   `learner_subscriptions` runs `private.ledger_open_schedule`, which starts
   the share earning day by day.

The e2e run (`e2e/specs/personas/learner-joins-and-pays.spec.ts`) pays KES
700 through Heltz with a fake Paystack fee of KES 10.50: the owner's Money
page shows KES 700 paid, "KES 300 + KES 10.50" in fees, and KES 389.50 for
the school. The postings are tabled in [payments.md](payments.md).

`hasFullAccess` now opens the course past level 16
(`app/lib/board/paywall.ts`, `app/lib/board/use-paywall.ts`) once
`VITE_PASSES=on`.

## 7. Month end

### A free school month

A link runs one month (`private.activate_link`). Then:

- **The reminder.** `/api/cron/nightly` (`app/routes/api/cron.nightly.ts`,
  Vercel Cron with `CRON_SECRET`) runs `sendMonthReminders`
  (`app/lib/cron/reminders.server.ts`): `links_ending_soon('3 days')` lists
  months ending within 3 days that were not reminded, leaving out a month a
  school pass keeps open. The learner and the school (its owner and the
  branch's admins) are emailed once, and `mark_links_reminded` stamps
  `reminded_at`.
- **Renewal.** "Renew a month" on the students list
  (`app/routes/school/student-change.tsx`, verb `renew`, intent
  `renew-student`) is `school_renew_student_link`: only an active link in its
  last 7 days (`renew_too_early` otherwise); it adds a month from the end and
  clears `reminded_at`.
- **Release, leave, switch, expire.** All end through `private.end_link`
  (`supabase/schemas/students/functions/link_lifecycle.sql`) with a reason:
  `released` (the school, `school_release_student`, the learner is emailed),
  `left` (the learner, `learner_leave_school`, from `/account/schools`),
  `switched` (they joined another school), and `expired` (the month ran out;
  `private.close_expired_links` closes it the next time anything looks).
  A school sees a learner's progress only while the link runs
  (`school_student_progress`, `supabase/schemas/progress/functions/school_student_progress.sql`).

### The books

- **Every night** the same job runs `importPayouts` and then
  `recogniseRevenue` (`app/lib/cron/ledger.server.ts`). `ledger_recognise`
  moves what each running pass earned up to today from unearned to revenue;
  a missed night is caught up. `ledger_record_settlement` records each
  Paystack payout once, DriveRush's own and each school subaccount's, posts
  it from "at Paystack" to the bank in that book, and checks it against the
  sales it paid out.
- **Closing a month.** DriveRush su closes a month that is over from
  `/console/finance/periods` (`app/routes/console/finance-period.tsx`,
  `close-period`): `admin_close_period`
  (`supabase/schemas/ledger/functions/ledger_admin.sql`) needs a reason and
  refuses the current month (`month_not_over`). After that no entry is dated
  inside it: a hand-made adjusting entry dated there is refused, and a late
  event is dated in the open month. `admin_reopen_period` opens it again with
  a reason kept. The e2e story is
  `e2e/specs/personas/books-close-a-month.spec.ts`.
- **Rules the database keeps:** every entry balances (deferred constraint
  triggers `journal_entries_balanced`, `journal_lines_balanced`), entries are
  never changed or deleted (`private.ledger_immutable`), a correction is a
  reversal (`admin_reverse_entry`), and only `private.post_entry` writes.
- **Statements.** The owner reads the school's book month by month at
  `/school/:schoolId/money` (`app/routes/school/money.tsx`, its own loader,
  owner only): `getSchoolBook`, `getTrialBalance` and `listJournal` from
  `app/database/ledger/queries.ts`. Staff read every book in the console's
  Finance pages ([console.md](console.md)).
- **Payouts.** Paystack pays the school's share to its bank itself, about two
  working days after each payment; DriveRush never holds a school's money.
  The import's caveats are in [payments.md](payments.md).

## 8. How the pages stay live and how data flows

### One read per frame

- **The school dashboard.** `app/routes/layouts/school-layout.tsx` reads
  everything once (`loadSchool`). The pages under it
  (`app/routes/school/*.tsx`) have no loader, except the Money page, and read
  it through `useSchool()` (`app/lib/school/use-school.tsx`).
- **The console.** `app/routes/layouts/console-layout.tsx` reads only who is
  here and the menu's badge (banks to check). Each console page has its own
  loader, opening with `getRequestClient` and `consoleGate`. One school's
  frame (`app/routes/console/school.tsx`) reads that school once; its tabs
  read it through `useConsoleSchool()` (`app/lib/console/use-console-school.ts`)
  and, for the owner's own pages, `useSchool()` through `SchoolScopeProvider`.
- **No re-read while moving about.** Each frame exports
  `shouldRevalidate = frameShouldRevalidate` (`app/lib/ui/frame-revalidate.ts`):
  switching tabs, opening a modal or typing in a list's search reads nothing
  again; a saved form, a live update or another school does.
- **Lists keep their state in the address** (`app/lib/ui/use-list-params.ts`,
  `app/lib/ui/use-tab-param.ts`, `app/components/list/`). The console carries
  the schools list's search into every link of one school
  (`useConsoleSchoolPath`), so "All schools" goes back to the same page of
  the same search.

### Every change is a modal route

A page shows and links; each change is a child route drawn in the page's
`<Outlet />` (`ModalForm`, `ConfirmModal` or `RouteModal` from
`app/components/console/route-modal.tsx`). The modal route has no loader (the
frame above it is gated) and its action opens with `requireUser` (school) or
`requireStaff` (console), then hands over to `schoolAction` or
`consoleAction`. A refusal answers 400 and nothing reloads; a success answers
`{ ok: true }`, the modal closes, and the frame re-reads behind it. One-tap
changes ("Email again", a livery's Publish) use `useInlineAction`
(`app/lib/forms/use-inline-action.ts`). The patterns are in
[../forms-and-data.md](../forms-and-data.md).

### Realtime

`supabase/schemas/realtime/school_broadcasts.sql`:

- Triggers on `payments` (status changes), `school_student_links`,
  `school_members`, `school_member_invites` and `school_payment_settings`
  run `private.broadcast_school_change`, which sends a message on the
  private topic `school:<id>`, and for money (`payments`,
  `school_payment_settings`) on `console` too.
- The message names only the table and the operation, never a name, an
  email or an amount.
- Who may listen is the policy on `realtime.messages`: a school's owner and
  admins on their school's topic, staff on every topic.

In the browser, `useLiveRevalidate` (`app/lib/realtime/use-live-revalidate.ts`)
joins the topics (the school layout and one school in the console join
`school:<id>`; the console layout joins `console`), waits until changes have
been quiet for 1.5 seconds and calls `revalidate()`. The loaders re-read
through row level security. If a topic is not joined, a 60-second poll runs
while the tab is visible. That is how, in
`e2e/specs/personas/owner-gets-ready.spec.ts`, the owner's Passes page shows
"Change bank" with no reload once staff approve it.

## 9. Where to look next

- Every role, status, table and function: [reference.md](reference.md) and
  [../database-access.md](../database-access.md).
- The staff console and the owner dashboard, page by page:
  [console.md](console.md).
- Running it locally and taking it live: [operations.md](operations.md).
- Adding a field, an intent, an email or a school:
  [changing-things.md](changing-things.md).
- The persona stories, one per person: `e2e/specs/personas/`.
