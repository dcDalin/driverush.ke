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
                ──hand-over──────▶ admin_hand_over_school ─▶ queues held invites, owner_invite
dashboard (owner) ──schoolAction─▶ school_update_profile, school_set_logo, school_request_bank
console (staff) ──review-bank────▶ admin_review_bank ─▶ public once private.is_active_school
dashboard (admin) ──add-student──▶ school_add_student (pending link) ─▶ queues student_invite
learner ──/pass?invite=──────────▶ start_pass_checkout ─▶ Paystack (split) ─▶ settle_payment
                                   ─▶ the school's track, the link active (enrolled)
                                   ─▶ ledger_post_sale, ledger_open_schedule (triggers)
learner ──account menu───────────▶ choose_track (which pass the app loads)
pg_cron ─▶ Edge Function payments ▶ settle_payment (missed), ledger_record_settlement
pg_cron (SQL) ───────────────────▶ ledger_recognise, progress_nightly
any write ─▶ broadcast_school_change ─▶ school:<id>, console ─▶ useLiveRevalidate
any change ─▶ private.audit ─▶ school_audit_events ─▶ route_audit_event ─▶ private.notify
                                   ─▶ the bell (user:<id>), the email queue ─▶ Edge Function
```

- **The database decides.** Every change is one `security definer` function
  under `supabase/schemas/` that checks the caller itself (`private.is_staff`,
  `private.can_manage_school`, `private.can_manage_branch`,
  `private.owns_open_school`). The app's checks are there to give a good
  message first, never as the only gate.
- **Every change leaves a trace.** The same function writes one row of the
  school's audit trail (`private.audit`, [../audit.md](../audit.md)) in its
  own transaction, and that row tells the people it concerns
  ([../notifications.md](../notifications.md)).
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
- **Emails from the database.** The site sends no email (owner,
  2026-12-09). The database function that makes a change queues its email
  in the same transaction (`private.queue_email`), and the Edge Function
  `notification-emails` sends it seconds after the commit, as it does the
  notification emails
  ([../notifications.md](../notifications.md#driverushs-own-emails)). A
  failed send is tried again and never undoes the change.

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
  leaves an owner invite in `school_member_invites` that the person accepts
  (section 4), whether or not the email has an account. The same
  transaction queues their invite (`owner_invite`) and the deal
  (`deal_notice`).

Either way the action redirects to `/console/schools/:schoolId`.

### The school's page in the console

`app/routes/console/school.tsx` is a layout route. Its loader opens with
`getRequestClient` and the gate the console's middleware asked
(`consoleGateOf`, `app/lib/console/gate.server.ts`), then reads two things at
once:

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
  email and default branches. `school_add_admin`
  (`supabase/schemas/schools/functions/school_admins.sql`) returns
  `invited` (a row in `school_member_invites` the person accepts or
  declines, account or not) or `updated` (an admin already; default
  branches replaced). The school is never told whether the email has an
  account (owner, 2026-11-30). At most 50 admins per school, pending invites
  included (`private.assert_admin_room`, triggers in
  `supabase/schemas/schools/triggers/school_triggers.sql`). An admin works
  in every branch; the branches are only where their forms start.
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
  is the owner or any admin of an active school and never staff, and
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
  `admin_set_sponsorship`. A sponsoring school with a live livery is named
  among the board's schools on the site; its cars reach only its own
  learners.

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
   it invites the owner through `private.set_school_owner` (`invited`, or
   `unchanged` when they own it already), and if the school was in `setup`
   it makes it `active` and
   renews every pending admin invite to 7 days from now (set-up may have
   taken longer than an invite lasts).
3. In the same transaction, on a first hand-over, it queues an
   `admin_invite` to every admin and admin invite staff invited during
   set-up, each with their branch names. Then the owner's `owner_invite`,
   "Run Upendo Driving School on DriveRush: accept your invite", whose
   button opens `/school`, with two lists built by `handOverLists` from what
   the database counted: what DriveRush did (its profile, 2 branches, 2
   admins) and what is left (its logo, its bank, its students); and the
   deal (`deal_notice`).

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
They sign in, or sign up with that email: signing up joins nothing (owner,
2026-11-30). `/school` reads `my_member_invites()` and `my_schools()`
(`supabase/schemas/schools/functions/member_invites.sql`) and lists the
invitations first, each with Accept and Decline. Accept is
`school_accept_member_invite`: it checks the invite's email against the
caller's confirmed address in `auth.users` (never a value from the
browser), then `private.accept_member_invites`
(`supabase/schemas/profiles/functions/match_pending_invites.sql`) turns it
into an `owner` row in `school_members` (an owner invite replaces the
current owner, `private.step_down_owner`). Decline is
`school_decline_member_invite`: the invite turns `declined`, and the school
sees it on its Team page. Both are audited.

With nothing to answer, `/school` opens the school the person used last
(the `dr_school` cookie, `app/lib/school/last-school.server.ts`; it only
remembers, and the dashboard still checks membership). `?all` lists every
school. In the dashboard's top bar, the school switcher
(`app/components/school/school-switcher.tsx`, the `switcher` prop of
`DashShell`) moves between schools; the account menu lists them too.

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
   (`app/routes/school/pass-bank.tsx`, `request-bank`, `RequestBankSchema`):
   the bank searched in Paystack's list (`/api/paystack-banks`), then the
   whole account shown back to check before it is sent.
   `schoolAction` checks the caller owns the school (`canManageSchool`) and
   hands the bank to Supabase (`sendSchoolBank`,
   `app/database/billing/paystack-changes.ts`): the Edge Function `payments`
   (`/bank-request`, `supabase/functions/payments/changes.ts`, owner
   2026-12-09) checks the owner again as the caller, refuses a second bank
   while one waits and a bank code not in `public.paystack_banks`, makes
   the Paystack subaccount under the school's name with its owner as the
   contact, labels it from
   `public.paystack_banks` and records it with the service role through
   `school_request_bank`
   (`supabase/schemas/billing/functions/school_passes.sql`), which checks
   the owner once more; the bank it replaced is switched off at Paystack. The first
   request also creates the school's `school_payment_settings` row: a code
   made from the slug (`private.new_pass_code`: its first ten letters and digits, so UPENDODRIV) and a starting
   price. The audit row (`bank_sent`) tells every staff member through the
   `bank_to_check` notification, on the bell and by email, and the same
   transaction emails every owner of the school (`bank_change`).
2. **Staff approve it** on the school's Payments tab
   (`app/routes/console/school-bank-review.tsx`, `review-bank`):
   `reviewBank` is `admin_review_bank`, which makes the waiting subaccount
   live (or clears it with a note the owner reads) and returns the one to
   switch off on Paystack (`switchOffSubaccount`). The same transaction
   queues the owner's email (`bank_decision`).
3. **The owner checks the price** at `/school/:schoolId/passes/price`
   (`app/routes/school/pass-price.tsx`, `set-pass-price`): `setPassPrice` is
   `school_set_pass_price`, owner only, at least `private.school_min_price(school)` (the `school_pass` plan's
   `min_school_price_kes`, KES 100, the same for every school; owner,
   2026-12-06) with no real ceiling. Before step 1 it answers `payments_not_set_up`.

The amounts, the split and why staff call the school before approving are in
[payments.md](payments.md).

## 5. A branch admin adds a learner

### The invite

An admin of Ruiru opens `/school/:schoolId/students/add`
(`app/routes/school/student-add.tsx`): an email and one of the school's open
branches, Ruiru first (`defaultBranchId`, `app/lib/school/branches.ts`). `schoolAction` validates `AddStudentSchema` and calls `addStudent`,
that is `school_add_student`
(`supabase/schemas/students/functions/school_students.sql`):

- `private.can_manage_branch`: the owner, or any admin, of an active school
  (an admin runs every branch, owner 2026-11-30). Never staff.
- The branch must be open and the school active.
- Already open with this school: an enrolment is refused (`already_linked`);
  a waiting invite is sent again within the limits below.
- At most `private.student_invite_daily_cap()` new invites a school a Nairobi
  day (`supabase/schemas/_private/limits.sql`).
- Otherwise a `pending` row in `school_student_links` with the email and no
  account, `source` `invite` (or `bulk` from "Add many") and `added_by` the
  caller. **Always an invite**: the school is never told whether the email
  has an account, and sees no progress until the learner pays. An audit row
  (`student_invited`) tells the school's people whose scope covers it, and a
  learner who already has an account with that email hears in the app.

In the same transaction `private.email_student_invite` queues
"Upendo Driving School added you on DriveRush" with a "Join Upendo Driving
School" button to `/pass?invite=<linkId>`: the school's checkout. "Add many"
(`app/routes/school/students-add-many.tsx`, `add-students`) sends up to 200
emails to `school_add_students`, which runs each one through
`school_add_student` and answers one row per email (invited, or why not).

### Expiry and "Email again"

`supabase/schemas/students/functions/invite_resend.sql`:

- A waiting student link (and an owner or admin invite) lapses 7 days after
  it was last sent. It stays `pending` but nothing offers it or counts it.
- "Email again" (`resend-student`, `school_resend_student_invite`) renews it
  for 7 days, at most 5 sends, at least 10 minutes apart
  (`private.invite_resend`: `resend_too_soon`, `resend_limit`). After 5,
  withdraw it and add the person again.
- The Invites page (`/school/:schoolId/invites`, the console's school
  Invites tab; `school_invites`, `school_invite_counts` in
  `supabase/schemas/schools/functions/school_invites.sql`) lists every
  invite with one status: waiting (with the day it expires), expired,
  accepted, declined or withdrawn. Admins see the students' invites, the
  owner and staff the team's too. Learners who joined with the school's
  code had no invite and are not listed. The emails, the learner's invite
  card and `/school` all say until when an invite is open.
- A learner who said no is never emailed again. The school is not told:
  the send counts and the toast says it was sent (`private.email_student_invite`
  queues nothing for a link in `school_invite_declines`).
- The same rules hold for admin invites (`resend-invite`,
  `school_resend_member_invite`). Sending one again never joins anyone: the
  person still accepts it.

### The learner pays to join

Owner, 2026-11-30: a learner joins a school only by paying its pass.

- **Signing up takes nothing up.** No invite of any kind is taken up at
  sign-up. A student invite carries no account; the learner finds it by
  their confirmed email (`my_school_invites`,
  `supabase/schemas/students/functions/student_months.sql`; the count is
  `pending_invites` in `my_entitlement()`).
- **Join is the school's checkout.** The account menu and `/account/schools`
  (`app/routes/account-schools.tsx`) draw `MySchool`
  (`app/components/account/my-school.tsx`), which reads
  `/api/me/school-invites` (`app/routes/api/me.school-invites.ts`). Each
  invite's "Join" is a link to `/pass?invite=<linkId>`, like the email's
  button. Paying is the yes: `settle_payment` enrols them on that invite
  (`private.activate_link`: `active`, `starts_at` now). Section 6 follows
  the money.
- **"No thanks" is private.** `learner_decline_school_link`
  (`supabase/schemas/students/functions/learner_links.sql`) writes a row in
  `school_invite_declines`, which only the learner and staff read. The
  invite leaves the learner's list and offers. To the school it stays
  `pending` until it lapses, exactly like one nobody answered.
- **Back with a school whose pass still runs.** A school that released a
  learner (or that they left) can invite them again. If their pass with that
  school is still running, `/pass` shows "Rejoin" (intent `rejoin`), which is
  `acceptSchoolInvite` (`app/database/learner/school-invites.ts`), that is
  `learner_accept_school_link`: the link starts with no payment. With no pass
  running there it answers `payment_required`, and they pay as anyone does.
- **Several schools at once.** A learner may be enrolled with several schools,
  each with its own pass and progress (section 7).

### The school's cars on the board

`my_entitlement()` (`supabase/schemas/billing/functions/my_entitlement.sql`)
answers for the track the learner chose (section 7): `tier: school` with
the school's slug while that school's pass runs and the school is active,
`paid` on their own track with a pass running, otherwise `free`. In the
browser, `useEntitlement` and `liveryRule` (`app/lib/auth/entitlement.ts`)
turn that into "this school's livery"; for everyone else, "the sponsor
schools take turns". The board finds the livery in the `board_schools()`
manifest (`app/lib/board/school-catalog.ts`, cached on the server by
`app/lib/board/school-catalog.server.ts`). An invite opens nothing:
`hasFullAccess` asks only whether a pass runs on the chosen track.

## 6. The learner pays the school's pass

1. **`/pass`** (`app/routes/pass.tsx`). The offers come from `my_pass_offers`
   (`listMyPassOffers`, `app/database/billing/checkout.ts`): on their own
   (the month pass, KES 1,200 list, and the three-month pass, at today's
   price from `private.current_price`, an offer struck through the list
   price), through a school waiting for them (its price; the invite
   they opened, `?invite=<linkId>`, comes first), through a school they are
   enrolled with (to renew), through a school they found with "Find my
   school" (a search of the schools that take payments by name or code,
   `SchoolPicker`, or the school's own link `/pass?code=UPENDODRIV` from its
   Passes page). There is no "30 more days" any more (owner, 2026-12-06).
   The own passes come first; an invite link shows only that school's pass;
   "I go to a driving school" is a collapsed card holding the search.
   The search is a shadcn Command in a Popover
   (`packages/ui/src/components/ui/async-searchable-dropdown.tsx`): it opens with the
   first paying schools by name (nothing typed), then a keyed fetcher
   loads `/api/pass-schools?q=` (`app/routes/api/pass-schools.ts`,
   `pass_school_search`) 250 ms after the last key, React Router cancels an
   older load, and picking a school puts its code in the address, so the
   page's own loader shows that school's pass. Under it, "What your school
   sees" (`app/components/pass/school-join-info.tsx`) says what the school
   sees and never sees, and the self-enrolment fee. Only a school that is
   public (`private.is_active_school`) and takes payments is offered. A
   learner with a pass running reads "You already have a pass with X that
   ends in N days" and that a pass on another track is a second one, with
   its own month and its own progress (`listMyTracks`,
   `app/database/learner/tracks.ts`). On the track where a pass runs there
   is no Pay button: "runs to <date>, you can renew from that day" (one pass
   at a time, owner 2026-12-06).
2. **The checkout starts in the database.** The action calls `startCheckout`
   (`app/database/billing/paystack-changes.ts`), which asks the Edge
   Function `payments` (`/checkout`, `supabase/functions/payments/changes.ts`,
   owner 2026-12-09) with the learner's session; it calls
   `start_pass_checkout(p_plan_code, p_school_code, p_branch_id, p_link_id)`
   (`supabase/schemas/billing/functions/passes.sql`): a school pass needs the
   learner's own invite or enrolment (`p_link_id`; `bad_invite` otherwise)
   or the school's code (`bad_code`), and the school must be public and take
   payments. It refuses `pass_running` while time still runs on the track
   the pass would go on (owner, 2026-12-06: one pass at a time per track),
   and `unknown_plan` for the retired extension. The branch is
   `p_branch_id` when the learner picked one (it is optional, owner
   2026-12-05), else their invite's or enrolment's, else
   the school's first open branch (oldest, then by name);
   `payments.branch_picked` says whether they picked it. A learner the
   school did not bring pays the **self-enrolment
   fee** on top (owner, 2026-12-05; `private.self_enrol_fee_for`,
   `supabase/schemas/billing/functions/self_enrolment.sql`): KES 200 on
   every pass, unless they have an invite from the school (pending, even
   lapsed, since paying takes it up), an enrolment the school made, or the
   school has enrolled them as its own since (`school_enrolled_at`). The
   floor (`price_below_min`) and the deal's percentage apply to the
   school's price alone. DriveRush's cut is that percentage in whole
   shillings, rounded down (`private.deal_cut_kes`, owner 2026-12-06: KES
   175 of KES 700 at 25%). It writes a `pending` row in `payments` with the
   amount, DriveRush's cut (`driverush_share_kes`), the school's share, the
   percentage (`deal_percent`) and the fee (`self_enrol_fee_kes`,
   `self_enrol_cover_kes`) fixed here, never
   by the browser, and the pass's length (`period`), its list price
   (`list_price_kes`) and the su's offer it got (`price_offer_id`). An own
   pass costs `private.current_price`: a live offer, else the list price. A try of the last 30 minutes still waiting is answered again;
   otherwise a new `dr_` reference, at most `private.checkout_hourly_cap()`
   an hour.
3. **Paystack with the split.** The function's `initializeTransaction`
   (`supabase/functions/_shared/paystack/client.ts`) sends the school's subaccount,
   `transaction_charge` (DriveRush's cut in KES from checkout: KES 175 on a
   KES 700 price at Heltz's 25%; with a self-enrolment fee, the cut plus
   KES 194 of the fee, the other KES 6 left with the school for Paystack's
   fee on it: KES 369, sent as 36900 subunits, on Heltz's KES 700) and
   `bearer: "subaccount"`, so Paystack's fee comes out of the school's share.
   The learner pays by M-PESA or card on Paystack's page.
4. **Settling** is Supabase's (owner, 2026-12-09). Paystack calls the
   Edge Function `payments` at `/webhook`
   (`supabase/functions/payments/webhook.ts`; the gate is the signature)
   and sends the learner back to `/pass/done` (`app/routes/pass-done.tsx`),
   which asks the same function at `/confirm` with the learner's session
   (`app/database/billing/confirm.ts`). Both run `confirmPayment`
   (`supabase/functions/_shared/payments/confirm.ts`), which asks Paystack
   (`verifyTransaction`) and then `settle_payment`, as the reconcile job
   does for a webhook that never came. It is idempotent, so whichever
   comes first wins. It
   marks the payment `succeeded` and adds a pass in
   `learner_subscriptions` for the length fixed at checkout (a calendar
   month, or three) on the learner's track for that school (made now if it
   is the first, section 7). Checkout refused a pass while one ran there, so
   it starts now; if two checkouts were both paid (two tabs), the money is
   never refused: the second starts when the first ends and a
   `settled_while_running` row goes in `public.platform_audit_events`.
   Passes on other tracks are not touched. A school pass enrols
   the learner: their pending invite turns `active` (and a private "no
   thanks" on it is removed), or, paid by code with no invite, a new
   `active` link on the payment's branch with `source` `school_code`, no
   `added_by` and `branch_choice` `picked` or `assigned` (the school sees
   which, and moving them clears it) ("Joined by themselves"; the payment
   carried the fee, and an
   invite sent between checkout and payment is still taken up, fee paid).
   The new pass's track becomes the
   chosen one. The link's `pass_ends_at` follows the pass (a trigger), and
   an audit row (`learner_joined` or `pass_renewed`) tells the school and
   the learner.
5. **The books post themselves** in the same transaction: the trigger
   `payments_post_to_ledger`
   (`supabase/schemas/ledger/triggers/ledger_triggers.sql`) runs
   `private.ledger_post_sale` (`supabase/schemas/ledger/functions/ledger_postings.sql`),
   which books DriveRush's cut as unearned revenue in DriveRush's book and
   the whole sale in the school's statement; the trigger on
   `learner_subscriptions` runs `private.ledger_open_schedule`, which starts
   the cut earning day by day.

The e2e run (`e2e/specs/personas/learner-joins-and-pays.spec.ts`) pays KES
700 through Heltz with a fake Paystack fee of KES 10.50: the owner's Money
page shows KES 700 paid, "KES 175 + KES 10.50" in fees (Heltz's deal is
25%), and KES 514.50 for the school. The postings are tabled in [payments.md](payments.md).

`hasFullAccess` opens the locked part of the course
(`app/lib/board/paywall.ts`, `app/lib/board/use-paywall.ts`) wherever
accounts are on.

## 7. Passes and tracks

Owner, 2026-11-30: a learner may hold several passes at once, each with its
own progress.

- **A track** is one line of progress: a row in `learner_tracks`
  (`supabase/schemas/billing/tables/learner_tracks.sql`). Every account has
  one own track (`school_id` null), made at sign-up by
  `private.ensure_own_track`
  (`supabase/schemas/billing/functions/learner_tracks.sql`). Each school the
  learner pays for adds one track, made at the first payment.
- **A copy at the first payment.** `settle_payment` makes the school's track
  with `copied_from` set to the track they were on (the chosen one), and
  `private.copy_track_progress` copies its board onto it. The learner starts
  the school's pass where they were.
- **Passes belong to a track** (`learner_subscriptions.track_id`). A learner
  pass (a month or three) and free time (the referral's 7 days, the su's
  grants) go on the own track, a school pass on that school's track.
  Passes on different tracks run in parallel from purchase; on the same
  track there is one pass at a time (owner, 2026-12-06): checkout refuses
  `pass_running`, the learner renews once it ends, and free time is added
  after what runs. The extension is gone.
- **Only the board is per track.** `private.track_stores()` is the `board`
  store: the course levels and mock-test results. The Pelican and 3D sign
  trainers, the streak, today's drive, the test date and the proud moments
  stay on the own track whichever track is chosen. In the browser the same
  list is `TRACK_STORES` in `app/lib/progress/keys.ts`.
- **The learner chooses.** The latest `chosen_at` is the track the app
  loads: its board, its livery, its pass. A new pass's track is chosen at
  once. `MyPasses` (`app/components/account/my-passes.tsx`) lists the tracks
  (`my_tracks()`) in the account menu and on `/account/schools`, and
  `PassChip` shows "Playing on: Heltz" above the levels for a learner with
  more than one. Choosing posts to `/api/me/tracks`
  (`app/routes/api/me.tracks.ts`, `ChooseTrackSchema` in
  `app/schemas/learner.ts`), which is `chooseTrack`
  (`app/database/learner/tracks.ts`), that is `choose_track`.
- **The switch on the phone.** `app/lib/progress/sync.ts` remembers which
  track the phone's board copy is (`ACTIVE_TRACK_KEY`). When the chosen
  track changes (the switcher, a new pass, another device), it saves the old
  board to its track, brings the new track's board down, keeps the board's
  own settings (sound, quality: `keepBoardSettings` in
  `app/lib/progress/sync-plan.ts`) and reloads the page.
- **Who may save.** `learner_progress` is keyed by track and store. Row
  level security lets a write through `private.can_write_progress`: any
  store on the own track; on a school track only the board, and only while
  its pass runs.
- **What `my_entitlement()` says**, for the chosen track: `tier`,
  `full_access`, `pass_starts_at`, `pass_ends_at` (the pass status bar's
  share is counted from the pass's own start, amber at 7 days left, red at
  3: `app/lib/pass/pass-status.ts`), and `chosen_track_id`, `own_track_id`,
  `writable` and `other_running` (another track has a pass running, so the
  app can offer a switch).

## 8. When a pass ends

- **The track turns read-only.** `writable` is false: its board can no
  longer be saved (`private.can_write_progress`), and the phone stops
  uploading it. `trackEnded` in `app/lib/board/paywall.ts` walls every level
  there; `app/components/board/pass-wall.tsx` says "Your Heltz pass has
  ended", keeps the progress to look at, and offers "Renew it" (the school's
  price again at `/pass`) and "Use my own progress" (`UseOwnProgress`: back
  to the own track, where the free levels are open).
- **The school keeps a view.** The link stays `active`. The students list
  shows "Pass ended (view only)" with the date and the progress as it was.
  Nothing ends a link by itself, and the nightly job does nothing here.
- **Told.** `pass_ending_soon` a week and a day before says they can renew
  on the end day; `pass_ended` the day it ends (`private.notify_daily`).
- **Renewing** at the school's price adds a month on the same track, from
  the day it ended. The progress picks up where it stopped.
- **A refund** (`refund_payment`) cancels the pass; the track turns
  read-only if no other pass runs on it, and the school sees the pass ended.

### Release and leave

Both end the link through `private.end_link`
(`supabase/schemas/students/functions/link_lifecycle.sql`) with a reason:
`released` (the school, `school_release_student`, the learner is emailed) or
`left` (the learner, `learner_leave_school`, from `/account/schools`). The
school stops seeing them at once. The learner keeps the pass, its track and
its livery until the pass ends. If the school invites them again while that
pass runs, they rejoin free (section 5).

### What a school sees

The school's reads
(`supabase/schemas/progress/functions/school_progress_reads.sql`:
`school_student_progress` for the dashboard's list, `school_roster` for the
Students page and its CSV, `school_student_detail` for a student's page,
`school_class_overview` for "Your class this week") return only learners
enrolled with the school, every branch for the owner and every admin, from
the progress tables: the board from the
school's own track, signs, practice time and the test date from the own
track, and `pass_ends_at` and `pass_running` of that school's pass. Never another
school's track or pass, never which track is chosen, never a "no thanks".
`getSchoolDashboard` (`app/database/schools/dashboard.ts`) turns it into
what the students list shows: Waiting for them, Invite expired, Paid until a
date, Pass ended (view only). Its filters are in
`app/lib/school/student-filters.ts`.

**Current students only.** The dashboard reads only current links
(`private.link_is_current`, `supabase/schemas/students/functions/current_students.sql`):
a pending invite until 30 days after it lapsed, an enrolment until 30 days
after `school_student_links.pass_ends_at`. Two partial indexes make each a
range read, so a school with years of history reads only its recent rows
(`supabase/tests/database/performance.test.sql` checks the plans on 5,000
links). The roster and its CSV take `when=past` for the rest, a page at a
time. `linkIsCurrent` in the same filters file mirrors the rule, and
`test/db/current-students.test.ts` checks the two agree.

## 9. The books

- **Every day** (pg_cron, `private.setup_jobs`) the Edge Function
  `payments` imports Paystack's payouts (`supabase/functions/payments/jobs.ts`,
  `payment-daily`), then plain SQL earns the day's revenue
  (`ledger-recognise`). `ledger_recognise` moves what each running pass
  earned up to today from unearned to revenue; a missed day is caught up.
  `ledger_record_settlement` records each Paystack payout, DriveRush's own
  and each school subaccount's, brings one first seen on its way up to
  date, posts it from "at Paystack" to the bank in that book once paid,
  and checks it against the sales it paid out.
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
  owner only): one read, `school_statement` (`getSchoolStatement` in
  `app/database/ledger/statements.ts`), which works the month out in
  Postgres (owner, 2026-12-09): the balance due from Paystack before and
  after, a row per entry, the totals and the sales by branch. Above the
  month, always (owner, 2026-12-17), today's "Paid to your bank so far" and
  "Paystack owes you now" (`money_now`, `getMoneyNow`; zeros before the
  first pass). Staff read every book in the console's Finance pages
  ([console.md](console.md)), whose overview is one read too
  (`finance_overview`), and whose frame shows the same two figures above
  every tab for the book being read.
- **Payouts.** Paystack pays the school's share to its bank itself, about two
  working days after each payment; DriveRush never holds a school's money.
  The import's caveats are in [payments.md](payments.md).

## 10. How the pages stay live and how data flows

### One read per frame

- **The school dashboard.** `app/routes/layouts/school-layout.tsx` reads
  everything once (`loadSchool`). The pages under it
  (`app/routes/school/*.tsx`) have no loader, except the Money page, and read
  it through `useSchool()` (`app/lib/school/use-school.tsx`).
- **The console.** `app/routes/layouts/console-layout.tsx` reads only who is
  here and the menu's badge (banks to check). Each console page has its own
  loader, opening with `getRequestClient` and the gate the layout's
  middleware asked once for the request (`consoleGateOf`). One school's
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
  admins on their school's topic, staff on every topic, each person on
  their own `user:<id>`.
- Notifications use `user:<id>`: `private.notify` sends event
  `notification` with the notification's id, and the bell reads again
  (`app/lib/realtime/user-topic.ts`, `app/lib/notifications/use-notifications.ts`).

In the browser, `useLiveRevalidate` (`app/lib/realtime/use-live-revalidate.ts`)
joins the topics (the school layout and one school in the console join
`school:<id>`; the console layout joins `console`), waits until changes have
been quiet for 1.5 seconds and calls `revalidate()`. The loaders re-read
through row level security. If a topic is not joined, a 60-second poll runs
while the tab is visible. That is how, in
`e2e/specs/personas/owner-gets-ready.spec.ts`, the owner's Passes page shows
"Change bank" with no reload once staff approve it.

## 11. Where to look next

- Every role, status, table and function: [reference.md](reference.md) and
  [../database-access.md](../database-access.md).
- The staff console and the owner dashboard, page by page:
  [console.md](console.md).
- Running it locally and taking it live: [operations.md](operations.md).
- Adding a field, an intent, an email or a school:
  [changing-things.md](changing-things.md).
- Who did what, and who hears it: [../audit.md](../audit.md),
  [../notifications.md](../notifications.md).
- The persona stories, one per person: `e2e/specs/personas/`.
