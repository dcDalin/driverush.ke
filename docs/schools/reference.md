# Schools platform reference

**Audience: developers.** Everything you look up rather than read: roles,
statuses, limits, tables, SQL functions, routes, intents, emails, realtime,
the payment jobs, environment and tests. Every section names the file its
facts live in; when the two disagree, the file is right. The story of how
the pieces fit is [how-it-works.md](how-it-works.md); the terms are in
[glossary.md](glossary.md).

## 1. Where the code is

| Layer                  | Where                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Database (the truth)   | `supabase/schemas/` in the order of `supabase/config.toml` `schema_paths`; house rules in `supabase/schemas/README.md`                |
| Who may call what      | `supabase/tests/database/000_security_manifest.test.sql`; grants in `supabase/schemas/_grants/`                                       |
| Typed data layer       | `app/database/` (one function per read or change; see [database-access.md](../database-access.md))                                    |
| Form and action shapes | `app/schemas/school.ts`, `app/schemas/console.ts`, `app/schemas/billing.ts`, `app/schemas/ledger.ts`                                  |
| School dashboard       | `app/routes/layouts/school-layout.tsx`, `app/routes/school/`, `app/lib/school/`                                                       |
| Console                | `app/routes/layouts/console-layout.tsx`, `app/routes/console/`, `app/lib/console/`, `app/components/console/`                         |
| Payments               | `app/lib/payments/`, `app/database/billing/`; the flow in [payments.md](payments.md)                                                  |
| The books              | `supabase/schemas/ledger/`, `app/lib/ledger/`, `app/database/ledger/`                                                                 |
| Media and liveries     | `supabase/schemas/storage/school_media_bucket.sql`, `app/lib/board/school-catalog.ts`, `seed/livery-publish.ts`; [media.md](media.md) |
| Emails                 | `app/lib/email/`; notification emails in `supabase/functions/` ([notifications](../notifications.md))                                 |
| Audit trail            | `supabase/schemas/audit/`, `app/database/schools/activity.ts`, `app/lib/school/activity.ts` ([audit](../audit.md))                    |
| Notifications          | `supabase/schemas/notifications/`, `app/database/notifications.ts`, `app/lib/notifications/`, `app/components/notifications/`         |
| Payment jobs           | `supabase/functions/payments/`, `supabase/schemas/billing/functions/payment_jobs.sql`                                                 |

## 2. Roles

### 2.1 Platform roles

`public.app_role` in `supabase/schemas/profiles/enums/app_role.sql`, held in
`user_roles` (`supabase/schemas/profiles/tables/user_roles.sql`).

| Role              | Who                   | How it is granted                                                                                                                      | What it may do                                                                                                                                                                                                                                                                                                                             |
| ----------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `user`            | every account         | added at sign-up by `private.handle_new_user` (`supabase/schemas/profiles/functions/handle_auth_users.sql`); never revoked             | its own profile, progress tracks, school links and passes                                                                                                                                                                                                                                                                                  |
| `driverush_admin` | DriveRush staff       | a su grants it with `grant_platform_role` (`supabase/schemas/profiles/functions/grant_platform_role.sql`), from `/console/staff/grant` | the console: create, set up, hand over, suspend and archive schools; liveries and sponsorship; review banks; a school's pass code; read every school, payment and book                                                                                                                                                                     |
| `driverush_su`    | DriveRush super-users | the same function, by another su; locally the seed makes one (`SEED_SU_EMAIL`, `seed/README.md`)                                       | everything staff may, plus: grant and revoke platform roles, set a school's bank directly, refund DriveRush's own passes, post adjusting entries, reverse entries, close and reopen months; run prices, offers and the school pass's terms, give a learner free time, read the platform audit trail (`/console/pricing`, owner 2026-12-06) |

"Staff" in this doc means either console role. The checks are
`private.is_staff()` and `private.is_su()` in
`supabase/schemas/profiles/functions/platform_roles.sql`. They read
`user_roles` directly, so a revoked role stops at once. The app reads the
token's `user_role` claim for routing only (`isStaffRole`, `isSuRole` in
`app/database/auth/roles.ts`).

### 2.2 The staff session rule

A console role counts only on a password or Google session.
`private.signed_in_for_staff()` (`supabase/schemas/_private/signed_in_for_staff.sql`)
reads the token's `amr` and accepts `password` or `oauth`. An emailed
one-time code (also what a password reset signs in with) plays as a plain
learner:

- `private.has_platform_role` asks it first, so `is_staff` and `is_su` are
  false on a code session;
- `custom_access_token_hook` (`supabase/schemas/profiles/functions/custom_access_token_hook.sql`)
  writes `user_role = user` on such a session;
- `consoleGate` (`app/lib/console/gate.server.ts`) answers `sign-in-again`
  for staff on a code session (`holdsStaffRole`,
  `app/database/auth/held-role.ts`), and the console layout says why.

### 2.3 School roles and learners

| Who          | Where it lives                                                         | How someone gets it                                                                                             | What it may do                                                                                                                                                     |
| ------------ | ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Owner        | `school_members.role = 'owner'` (`public.school_role`), one per school | staff invite them (`admin_create_school` with an email, or `admin_hand_over_school`); they accept               | every branch; branches, team, profile, logos, price, bank, students; the Money page. Changes nothing while the school is not `active` (`private.owns_open_school`) |
| Branch admin | `school_members.role = 'admin'` plus `school_member_branches`          | the owner (or staff) invite them with `school_add_admin`; they accept                                           | students and pass earnings in every branch; reads the team and the branches; can leave (`school_leave_as_admin`); an admin of several schools is fine              |
| Learner      | `school_student_links` (invited, then enrolled by paying)              | a school's add is an invite; the learner joins by paying the school's pass (`settle_payment`), owner 2026-11-30 | their own links: pay to join, decline (privately), leave; their passes and tracks                                                                                  |

An admin works in every branch of their school (owner, 2026-11-30). The
branches in `school_member_branches` are only their default: forms that add
or move a student start there (`defaultBranchId` in
`app/lib/school/branches.ts`), and their notifications follow them (scope
`mine`, see [notifications](../notifications.md)). Owner only, still: the
bank, the price, the profile, team and branch changes, the Money page, and
admin invites.

The checks are in `supabase/schemas/schools/functions/school_access.sql`.
Policies use the two set helpers as `school_id in (select private.my_school_ids())`,
so Postgres runs them once per query, not once per row:

| Helper                        | True when                                                                                 |
| ----------------------------- | ----------------------------------------------------------------------------------------- |
| `private.is_school_owner`     | the caller owns the school                                                                |
| `private.is_school_member`    | the caller is its owner or one of its admins                                              |
| `private.can_see_branch`      | the caller is the owner or any admin of the branch's school (never staff by itself)       |
| `private.owns_open_school`    | the caller owns it and it is `active`                                                     |
| `private.can_manage_school`   | staff, or `owns_open_school`: branches, team, profile                                     |
| `private.can_manage_branch`   | `can_see_branch` and the school is `active`: students. Never staff                        |
| `private.has_school_link`     | the caller has a `pending` or `active` link with the school (to read its name and branch) |
| `private.my_school_ids`       | (a set) the schools the caller runs, owner or admin                                       |
| `private.my_owned_school_ids` | (a set) the schools the caller owns                                                       |
| `private.is_active_school`    | the school is public: `active`, a logo, a tagline or about text, and an open branch       |

### 2.4 Who may change what

What the database allows, and the app's own gate in front of it
(`STAFF_INTENTS` in `app/lib/school/action.server.ts`, the su checks in
`app/lib/console/action.server.ts`).

| Change                                        | Owner | Branch admin | Staff           | su  |
| --------------------------------------------- | ----- | ------------ | --------------- | --- |
| Add, move, release, withdraw, resend students | yes   | every branch | no (reads only) | no  |
| Branches, branch details                      | yes   | no (reads)   | yes             | yes |
| Add, re-branch, remove admins; admin invites  | yes   | no (reads)   | yes             | yes |
| Owner invites (withdraw, send again)          | no    | no           | yes             | yes |
| Profile words, logos                          | yes   | no           | yes             | yes |
| Pass price                                    | yes   | no           | no              | no  |
| Send a bank for review                        | yes   | no           | no              | no  |
| Review a bank; set the pass code              | no    | no           | yes             | yes |
| Set a bank directly                           | no    | no           | no              | yes |
| Create, hand over, set status                 | no    | no           | yes             | yes |
| Liveries, sponsorship                         | no    | no           | yes             | yes |
| Refund DriveRush's own pass; change the books | no    | no           | no              | yes |
| Grant and revoke staff roles                  | no    | no           | no              | yes |

Staff never open `/school/:schoolId`: its loader answers staff with the
state `staff` and points them to the console.

## 3. Statuses

### 3.1 School status

`public.school_status` (`supabase/schemas/schools/enums/school_enums.sql`).
Console labels: `STATUS_LABEL` in `app/components/console/school-status.ts`.

| Value       | Console label | Meaning                                                                                                                          |
| ----------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `setup`     | Setting up    | Created with no owner. Hidden from learners, the board and the site; nobody is emailed. Leaves only by `admin_hand_over_school`. |
| `active`    | Active        | Invites learners; its owner and admins work. Public only once also ready (`private.is_active_school`).                           |
| `suspended` | Suspended     | Off the site and the board; its owner and admins read but change nothing.                                                        |
| `archived`  | Archived      | Put away: off everything; cannot be handed over.                                                                                 |

`admin_set_school_status` refuses `setup` (`invalid_status`) and refuses a
school still in set-up (`hand_over_first`).

### 3.2 Student link status and end reason

`public.student_link_status` and `public.link_end_reason`
(`supabase/schemas/students/enums/student_enums.sql`). The CHECK on
`school_student_links` keeps each status's dates consistent.

| Status      | Meaning                                                                                                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`   | An invite, waiting for the learner to pay the school's pass. Lapses at `expires_at` but stays `pending`. A learner's "no thanks" is kept apart (`school_invite_declines`), so it stays `pending` to the school. |
| `active`    | Enrolled: the learner paid this school (`settle_payment`). It stays `active` after the pass ends, so the school keeps a read-only view. A learner may be enrolled with several schools.                         |
| `ended`     | The school released them or they left; `end_reason` says which.                                                                                                                                                 |
| `cancelled` | The school withdrew the invite before it started ("Withdraw").                                                                                                                                                  |

| End reason | When                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `released` | the school ended it (`school_release_student`); the learner keeps the pass and its track until it ends |
| `left`     | the learner left (`learner_leave_school`); the same                                                    |

A pass that ends leaves the link `active` (owner, 2026-11-30); only a
release or a leave ends it. The link keeps a copy of when its pass ends
(`school_student_links.pass_ends_at`), kept by triggers on
`learner_subscriptions` and on enrolment
(`supabase/schemas/students/functions/current_students.sql`). It is never
null on an `active` link: with every pass refunded it is the day they
joined.

**Current and past students** (owner, 2026-11-30). A link is current
(`private.link_is_current`) while it is `pending`, until 30 days after its
invite lapsed, or `active`, until 30 days after `pass_ends_at`
(`private.past_after()`). The dashboard reads current links only, through
the partial indexes `school_student_links_current_active_idx` and
`school_student_links_current_pending_idx`. The roster and its CSV take
`when=current|past`; "Past students" lists the rest. `linkIsCurrent` in
`app/lib/school/student-filters.ts` mirrors the rule, and
`test/db/current-students.test.ts` checks the two agree.

**How a learner joined** (`public.enrolment_source`, on
`school_student_links.source`): `invite` (an owner or admin added them),
`bulk` (with a class at once) or `school_code` (they found the school and
paid with its code; `added_by` is null). `added_by` is who invited them.
The roster shows "Joined by themselves" and filters on it ("Joined by
themselves", "Invited by the school"); the CSV has both columns; the
console's Insights compares self-joined learners per school. A self-joined
learner pays the self-enrolment fee on each pass until the school enrols
them as its own (`school_enrol_self_joined`: `school_enrolled_at`,
`school_enrolled_by`; owner, 2026-12-05); the roster then says "Enrolled by
you", the CSV "on their own, then enrolled", and `source` keeps how they
came.

**A self-joined learner's branch** (`public.branch_choice`, on
`school_student_links.branch_choice`; owner, 2026-12-05): `picked` (they
chose it on `/pass`) or `assigned` (they left it, so they start at the
school's first open branch). Null for everyone the school brought, and once
the school moves them (`school_move_student_branch`). The roster shows
"Branch not picked", the student's page "(their pick)" or "(not their
pick)", the CSV "branch not picked"; `school_roster`,
`school_student_detail` and the `learner_joined` audit row carry it.

The students list shows Waiting for them, Invite expired, Paid until a date,
or Pass ended (view only) (`app/components/school/students-panel.tsx`). Its
filters (`STUDENT_STATUSES` in `app/lib/school/student-filters.ts`):
Everyone, Paid now, Pass ended, Waiting to join, Invite expired.

### 3.3 Member invite status

`public.invite_status` on `school_member_invites`: `pending` (waiting for
the person's answer; lapses at `expires_at`), `accepted` (they said yes:
`school_accept_member_invite`, which runs `private.accept_member_invites`),
`declined` (they said no: `school_decline_member_invite`; the Team page
shows it as "Declined" for 30 days, `listDeclinedMemberInvites`),
`cancelled` (withdrawn by the school). Nothing is taken up at sign-up.

### 3.4 Livery status

`public.livery_status` on `school_liveries`: `draft` (staff preview only),
`live` (the school's one shown livery; a unique index allows one per school),
`retired` (off the board). Staff insert only drafts; `admin_publish_livery`
and `admin_retire_livery` are the only ways to change `status`.

### 3.5 Payments and passes

`supabase/schemas/billing/enums/billing_enums.sql`. Console labels in
`app/components/console/payments-panel.tsx`.

| Enum                  | Value       | Meaning                                                                |
| --------------------- | ----------- | ---------------------------------------------------------------------- |
| `payment_status`      | `pending`   | Started, not paid ("Started, not paid"): `start_pass_checkout` made it |
|                       | `succeeded` | Paid ("Paid"): `settle_payment` after Paystack confirmed it            |
|                       | `failed`    | Did not go through: `fail_payment`; a settled payment is never failed  |
|                       | `refunded`  | Money went back: `refund_payment`; its pass is cancelled               |
| `subscription_status` | `active`    | A pass that counts while `now()` is between `starts_at` and `ends_at`  |
|                       | `cancelled` | Never counts (a refunded pass)                                         |
| `plan_audience`       | `learner`   | Every plan on sale                                                     |
|                       | `school`    | Unused: schools pay nothing                                            |

`learner_subscriptions.source` is `payment`, `grant` (the su's free time,
plan `staff_grant`) or `referral` (an inviter's 7 days). Every pass is a
calendar month (`interval '1 month'`) or three, never 60 days (owner,
2026-12-06).

### 3.6 Ledger

`supabase/schemas/ledger/enums/ledger_enums.sql` and
`supabase/schemas/ledger/tables/ledger_tables.sql`.

| What                          | Values                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `journal_kind`                | `sale`, `recognition`, `payout`, `refund`, `chargeback`, `adjustment`, `reversal`                                  |
| `ledger_account_type`         | `asset`, `liability`, `equity`, `revenue`, `expense`                                                               |
| `ledger_side`                 | `debit`, `credit` (an account's normal side)                                                                       |
| `journal_entries.source_type` | `payment`, `settlement`, `schedule`, `manual`, `entry`                                                             |
| `revenue_schedules.status`    | `running` (earning), `done` (fully earned), `stopped` (refunded)                                                   |
| A month (`ledger_periods`)    | open (no row, or `closed_at` null after a reopen) or closed (`closed_at` set). Only a month that is over can close |

The chart of accounts of each kind of book is `private.ledger_seed_chart`
(`supabase/schemas/ledger/functions/ledger_core.sql`), explained in
[payments.md](payments.md#the-books-owner-2026-11-28).

## 4. Limits

Each value has one home: the file in the last column. Prose elsewhere links
here.

| Limit                                                | Value                                                                                                              | Where                                                                                                                                                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admins per school (waiting invites count)            | 50                                                                                                                 | `private.assert_admin_room` in `supabase/schemas/schools/functions/admin_limit.sql`; `MAX_ADMINS` in `app/lib/school/admins.ts`                                                                                              |
| An invite (student or member) lasts                  | 7 days from its last send (`private.invite_lifetime`, `INVITE_DAYS`)                                               | `expires_at` defaults in the two tables; renewed by the resend functions                                                                                                                                                     |
| Sends per invite, and the gap between them           | 5, at least 10 minutes apart                                                                                       | `private.invite_resend` in `supabase/schemas/students/functions/invite_resend.sql`; `MAX_SENDS` in `app/lib/school/student-filters.ts`                                                                                       |
| New student invites per school per Nairobi day       | 500                                                                                                                | `private.student_invite_daily_cap` in `supabase/schemas/_private/limits.sql`                                                                                                                                                 |
| Emails in one "Add many"                             | 200                                                                                                                | `private.school_add_students` in `supabase/schemas/students/functions/student_months.sql`                                                                                                                                    |
| Stores kept per track                                | the board only                                                                                                     | `private.track_stores` in `supabase/schemas/billing/functions/learner_tracks.sql`; `TRACK_STORES` in `app/lib/progress/keys.ts`                                                                                              |
| Checkouts per learner per hour                       | 10                                                                                                                 | `private.checkout_hourly_cap` in `supabase/schemas/_private/limits.sql`                                                                                                                                                      |
| A waiting checkout is reused for                     | 30 minutes                                                                                                         | `private.start_pass_checkout` in `supabase/schemas/billing/functions/passes.sql`                                                                                                                                             |
| Pass lengths                                         | a calendar month (`learner_pass`, `school_pass`), three months (`learner_pass_3m`)                                 | `supabase/migrations/20261124080100_reference_plans.sql` (first values only)                                                                                                                                                 |
| Own pass prices and offers                           | list KES 1,200 a month, KES 3,000 three months, to start; offers below list                                        | the su (`/console/pricing`): `plans.price_kes`, `public.price_offers`, `private.current_price` in `supabase/schemas/billing/functions/pricing.sql`                                                                           |
| Passes running per track                             | one (renew once it ends)                                                                                           | `pass_running` in `private.start_pass_checkout`, `supabase/schemas/billing/functions/passes.sql`                                                                                                                             |
| Pass status bar colours                              | amber at 7 days left, red at 3                                                                                     | `app/lib/pass/pass-status.ts`                                                                                                                                                                                                |
| Free time the su gives at once                       | up to 12 months and 90 days                                                                                        | `private.admin_grant_time` in `supabase/schemas/billing/functions/pricing.sql`                                                                                                                                               |
| Lowest school price                                  | KES 100, the same for every school (`min_school_price_kes`, set by the su, 50 to 5,000)                            | `private.school_min_price` in `supabase/schemas/billing/functions/school_passes.sql`; `SCHOOL_MIN_PRICE_KES` in `app/schemas/billing.ts`                                                                                     |
| DriveRush's cut of a school pass                     | the school's deal, 10% to 50% of its price, rounded down to the shilling (40% for a new school: `default_percent`) | `school_deals` CHECK; `private.deal_percent` and `private.deal_cut_kes` in `supabase/schemas/billing/functions/school_deals.sql`; `DEAL_PERCENT_MIN`, `DEAL_PERCENT_MAX`, `DEAL_PERCENT_DEFAULT` in `app/schemas/billing.ts` |
| A deal's term                                        | 6 months                                                                                                           | `deal_months` in `supabase/migrations/20261124080100_reference_plans.sql`                                                                                                                                                    |
| A deal's end told                                    | 30 days before, once                                                                                               | `private.notify_daily` in `supabase/schemas/notifications/functions/notification_jobs.sql`                                                                                                                                   |
| A pass's end told                                    | a week and a day before (`pass_ending_soon`), and the day it ends (`pass_ended`)                                   | `private.notify_daily` in the same file                                                                                                                                                                                      |
| A new school's first price                           | 700                                                                                                                | `school_payment_settings.price_kes` default                                                                                                                                                                                  |
| School manifest kept by the server                   | 5 minutes                                                                                                          | `CATALOG_TTL_MS` in `app/lib/board/school-catalog.server.ts`                                                                                                                                                                 |
| Bucket file size and types                           | 5 MB; WebP, PNG, JPEG                                                                                              | `supabase/schemas/storage/school_media_bucket.sql` and `supabase/config.toml`                                                                                                                                                |
| Logo upload                                          | 5 MB                                                                                                               | `LOGO_MAX_BYTES` in `app/schemas/school.ts`                                                                                                                                                                                  |
| Realtime: quiet before a re-read, fallback poll      | 1.5 s, 60 s                                                                                                        | `app/lib/realtime/use-live-revalidate.ts`                                                                                                                                                                                    |
| Console schools per page, payments per page, journal | 20, 25, 50                                                                                                         | `CONSOLE_PAGE_SIZE`, `PAYMENTS_PAGE_SIZE`, `JOURNAL_PAGE` in `app/database/console/queries.ts`, `app/database/billing/school.ts`, `app/database/ledger/queries.ts`                                                           |
| Students per page                                    | 25                                                                                                                 | `STUDENTS_PAGE_SIZE` in `app/lib/school/student-filters.ts`                                                                                                                                                                  |
| A student stays current after their end              | 30 days                                                                                                            | `private.past_after` in `supabase/schemas/students/functions/current_students.sql`; `PAST_AFTER_DAYS` in `app/lib/school/student-filters.ts`                                                                                 |
| A declined team invite shows on the Team page        | 30 days                                                                                                            | `listDeclinedMemberInvites` in `app/database/schools/queries.ts`                                                                                                                                                             |
| Notifications kept                                   | read 90 days, unread 180                                                                                           | `private.prune_notifications` in `supabase/schemas/notifications/functions/notification_jobs.sql`                                                                                                                            |
| Tries at a notification email                        | 5                                                                                                                  | `private.claim_notification_emails` in the same file                                                                                                                                                                         |

## 5. Tables

Every table has row level security; who reads and writes each is in
[database-access.md](../database-access.md) and `tests.table_access` in the
manifest.

### 5.1 Profiles (`supabase/schemas/profiles/tables/`)

| Table                 | One row per                                     | Key columns                                                                                                                                          |
| --------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`            | account                                         | `email` (mirrors `auth.users`), `full_name`, `avatar_url`                                                                                            |
| `user_roles`          | account and platform role                       | `user_id`, `role`                                                                                                                                    |
| `learner_acquisition` | learner, saved once at `/welcome` (first touch) | `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `click_id` (`fbclid`, `ttclid` or `gclid`, never the id), `landing_path`, `first_seen_at` |

### 5.2 Schools (`supabase/schemas/schools/tables/`)

| Table                    | One row per                     | Key columns                                                                                           |
| ------------------------ | ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `schools`                | driving school                  | `slug` (its id outside the database), `name`, `status`                                                |
| `school_branches`        | branch                          | `name`, `town`, `is_active`, `address`, `lat`, `lng`, `phone`, `hours`                                |
| `school_members`         | owner or admin of a school      | `role`; one owner per school (unique index)                                                           |
| `school_member_branches` | admin and their default branch  | `member_id`, `branch_id`, `school_id` (both keys carry the school)                                    |
| `school_member_invites`  | owner or admin invited by email | `role`, `branch_ids`, `keep_previous_owner`, `status`, `expires_at`, `sent_count`, `last_sent_at`     |
| `school_profiles`        | school (made on its first edit) | `tagline`, `about`, contacts, `socials`, `brand_paint`, `brand_ink`, `logo`, `logo_mono`              |
| `school_liveries`        | livery                          | `status`, `label`, `base_color`, `rail`, `paint`, `top_board`, `banner`, `posters`, `marks`, `thumbs` |
| `school_sponsorships`    | sponsorship period              | `starts_on`, `ends_on` (Kenyan dates; null runs until ended), `note`                                  |

### 5.3 Students and progress

| Table                    | File                                                          | One row per                                     | Key columns                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `school_student_links`   | `supabase/schemas/students/tables/school_student_links.sql`   | school's link to a learner email (history kept) | `branch_id`, `email`, `user_id` (only once they pay), `status`, `source`, `added_by`, `school_enrolled_at`, `school_enrolled_by`, `pass_ends_at`, `starts_at`, `ended_at`, `end_reason`, `expires_at`, `sent_count` |
| `school_invite_declines` | `supabase/schemas/students/tables/school_invite_declines.sql` | invite the learner said no to                   | `link_id`, `user_id`, `declined_at`; read by the learner and staff, never the school                                                                                                                                |
| `learner_progress`       | `supabase/schemas/progress/tables/learner_progress.sql`       | track and app store                             | primary key (`track_id`, `store`); `user_id`, `data`, `version`                                                                                                                                                     |

### 5.4 Billing (`supabase/schemas/billing/tables/`)

| Table                     | One row per                                                                   | Key columns                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `plans`                   | thing on sale (reference rows, prices the su's)                               | `code` (`learner_pass`, `learner_pass_3m`, `school_pass`, `staff_grant` not sold; `learner_extension` and two old ones off), `price_kes` (the list price), `period`, `limits` (the school pass's terms: `default_percent`, `min_school_price_kes`, `deal_months`, `self_enrol_fee_kes`, `self_enrol_paystack_cover_kes`) |
| `price_offers`            | price the su runs on an own pass for a while (never removed)                  | `plan_id`, `price_kes` (below list), `label`, `starts_at`, `ends_at`, `stopped_at`, `created_by`, `stopped_by`                                                                                                                                                                                                           |
| `payments`                | checkout try                                                                  | `amount_kes`, `driverush_share_kes`, `school_share_kes`, `deal_percent` (the deal's percentage it was sold at; empty on own passes), `fee_kes`, `self_enrol_fee_kes`, `self_enrol_cover_kes`, `period`, `list_price_kes`, `price_offer_id`, `provider_ref` (our `dr_` reference), `status`, `school_id`, `branch_id`     |
| `learner_subscriptions`   | pass                                                                          | `track_id`, `starts_at`, `ends_at` (one at a time on a track, parallel across tracks), `status`, `source`, `payment_id`                                                                                                                                                                                                  |
| `learner_tracks`          | learner's progress track: one own (`school_id` null), one per school paid for | `school_id`, `copied_from`, `chosen_at` (the latest is the one the app loads)                                                                                                                                                                                                                                            |
| `school_payment_settings` | school that takes payments                                                    | `code` (HELTZ), `price_kes`, `paystack_subaccount_code`, `bank_label`, the `pending_*` bank waiting for review, `review_note`, `is_active`                                                                                                                                                                               |
| `school_deals`            | deal DriveRush set for a school (append-only)                                 | `driverush_percent` (10 to 50, of the school's price), `starts_on`, `ends_on`, `note`, `notified_at`, `acknowledged_at`, `acknowledged_by`                                                                                                                                                                               |
| `school_subscriptions`    | school plan period                                                            | unused by the app: schools pay nothing                                                                                                                                                                                                                                                                                   |
| `free_pass_invites`       | free pass the su emailed to one person (owner, 2026-12-18)                    | `email`, `full_name`, `months` (1 to 12), `note`, `status` (pending, accepted, cancelled), `expires_at`, `sent_count`, `accepted_by`, `subscription_id`; no client reads it                                                                                                                                              |

### 5.5 Ledger (`supabase/schemas/ledger/tables/ledger_tables.sql`)

| Table                  | One row per                                                         |
| ---------------------- | ------------------------------------------------------------------- |
| `ledger_books`         | book: DriveRush's (`school_id` null) and one per school             |
| `ledger_accounts`      | account of a book: `code`, `name`, `type`, `normal_side`            |
| `journal_entries`      | event: `kind`, `entry_date`, `idempotency_key`, `reverses_entry_id` |
| `journal_lines`        | debit or credit to one account                                      |
| `ledger_periods`       | month that was ever closed                                          |
| `revenue_schedules`    | pass's DriveRush share being earned day by day                      |
| `paystack_settlements` | Paystack payout to a bank, imported daily                           |

### 5.6 Audit trail and notifications

| Table                      | File                                                      | One row per                                                                                                                                                                                                     |
| -------------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `school_audit_events`      | `supabase/schemas/audit/tables/school_audit_events.sql`   | thing done in a school: `action`, `actor_id`, `actor_role`, the link, member or subject, `detail`                                                                                                               |
| `platform_audit_events`    | `supabase/schemas/audit/tables/platform_audit_events.sql` | thing DriveRush did that belongs to no school (a price, an offer, the school pass's terms, free time, `settled_while_running`): `action`, `actor_id`, `subject_user_id`, `detail`; append-only, the su reads it |
| `notification_kinds`       | `supabase/schemas/notifications/tables/notifications.sql` | kind of notification, synced from the code (`retired_at` when taken out)                                                                                                                                        |
| `notifications`            | same                                                      | notification for one person: `kind`, `params`, `path`, `dedupe_key`, `read_at`, `email_state`                                                                                                                   |
| `notification_preferences` | same                                                      | person, kind and school (or everywhere): `in_app`, `email`                                                                                                                                                      |
| `notification_scopes`      | same                                                      | person and school: `all`, `mine` or `none`                                                                                                                                                                      |

The guides: [audit trail](../audit.md), [notifications](../notifications.md).

### 5.7 Outside `public`

| What                                                                    | File                                                                                                      |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `storage.buckets` row `school-media` and its `storage.objects` policies | `supabase/schemas/storage/school_media_bucket.sql`                                                        |
| The `realtime.messages` read policy                                     | `supabase/schemas/realtime/school_broadcasts.sql`                                                         |
| The pgmq queue `notification_emails`, the pg_cron jobs, Vault secrets   | `supabase/schemas/notifications/functions/notification_jobs.sql` (`private.setup_jobs`, data, not schema) |

## 6. SQL functions

Each client-callable function is a `security invoker` wrapper in `public`
over a `private` body of the same name (`supabase/schemas/README.md`).
Access and guard are from the manifest: **authenticated** means a signed-in
caller, **service** the service role only (the server), **anon** anyone.
Guards: `admin` is `private.is_staff`, `su` is `private.is_su`, `school` a
school role check, `self` the caller's own rows, `public` safe for anyone.

### 6.1 Schools, branches and the team

| Function                                                                                    | Access        | Guard  | What it does                                                                                                                                                                             | File                                                          |
| ------------------------------------------------------------------------------------------- | ------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `admin_create_school(text, text, text, integer, integer)`                                   | authenticated | admin  | Creates a school with its first deal (DriveRush's percentage, 10 to 50, and its months); with an owner email it is `active`, without one `setup`.                                        | `supabase/schemas/schools/functions/admin_schools.sql`        |
| `admin_hand_over_school(uuid, text, boolean)`                                               | authenticated | admin  | Invites an email to own the school (they take it when they accept), optionally keeping the old owner as an admin; a `setup` school goes `active` and its held admin invites are renewed. | same                                                          |
| `admin_set_school_status(uuid, school_status)`                                              | authenticated | admin  | Active, suspended or archived; never back to `setup`, never out of it.                                                                                                                   | same                                                          |
| `admin_list_schools(text, text, text, text, integer, integer)`                              | authenticated | admin  | One page of schools, searched and filtered by status, livery and sponsorship, with the total.                                                                                            | same                                                          |
| `admin_school_counts()`                                                                     | authenticated | admin  | Schools in all, in set-up, live and sponsoring today, for the console overview.                                                                                                          | same                                                          |
| `school_create_branch(uuid, text, text)`                                                    | authenticated | school | Adds a branch (`can_manage_school`).                                                                                                                                                     | `supabase/schemas/schools/functions/school_branches.sql`      |
| `school_update_branch(uuid, text, text, boolean)`                                           | authenticated | school | Renames, moves, closes or reopens a branch.                                                                                                                                              | same                                                          |
| `school_update_branch_details(uuid, text, double precision, double precision, text, jsonb)` | authenticated | school | Address, map pin, phone and opening hours.                                                                                                                                               | `supabase/schemas/schools/functions/school_profiles.sql`      |
| `school_add_admin(uuid, text, uuid[])`                                                      | authenticated | school | Invites an admin with default branches, account or not; returns `invited`, or `updated` for someone on the team already.                                                                 | `supabase/schemas/schools/functions/school_admins.sql`        |
| `school_set_admin_branches(uuid, uuid[])`                                                   | authenticated | school | Replaces an admin's default branches.                                                                                                                                                    | same                                                          |
| `school_remove_admin(uuid)`                                                                 | authenticated | school | Removes an admin.                                                                                                                                                                        | same                                                          |
| `school_cancel_member_invite(uuid)`                                                         | authenticated | school | Withdraws a waiting invite (an owner invite: staff only).                                                                                                                                | same                                                          |
| `school_leave_as_admin(uuid)`                                                               | authenticated | self   | An admin leaves the school; an owner cannot.                                                                                                                                             | same                                                          |
| `school_resend_member_invite(uuid)`                                                         | authenticated | admin  | Sends an owner or admin invite again within the limits; never joins anyone.                                                                                                              | `supabase/schemas/students/functions/invite_resend.sql`       |
| `my_schools()`                                                                              | authenticated | self   | The schools the caller runs: role, status, logo, default branches, unread notifications, scope.                                                                                          | `supabase/schemas/schools/functions/member_invites.sql`       |
| `my_member_invites()`                                                                       | authenticated | self   | Owner and admin invites waiting for the caller's confirmed email, not lapsed.                                                                                                            | same                                                          |
| `school_accept_member_invite(uuid)`                                                         | authenticated | self   | Says yes: joins with the invite's role and branches (an owner invite replaces the owner); returns the school.                                                                            | same                                                          |
| `school_decline_member_invite(uuid)`                                                        | authenticated | self   | Says no: the invite is `declined`, and the school sees it.                                                                                                                               | same                                                          |
| `school_activity(...)`                                                                      | authenticated | school | The audit trail, newest first, filtered and paged: owner and staff all of it, an admin their own rows.                                                                                   | `supabase/schemas/audit/functions/audit.sql`                  |
| `school_student_history(uuid, uuid)`                                                        | authenticated | school | Everything done about one student, for anyone who runs the school, and staff.                                                                                                            | same                                                          |
| `school_members_list(uuid)`                                                                 | authenticated | school | The owner and admins with email, name and branches.                                                                                                                                      | `supabase/schemas/schools/functions/school_members_list.sql`  |
| `grant_platform_role(uuid, app_role)`                                                       | authenticated | su     | Gives an account a platform role.                                                                                                                                                        | `supabase/schemas/profiles/functions/grant_platform_role.sql` |
| `revoke_platform_role(uuid, app_role)`                                                      | authenticated | su     | Takes one away (never `user`, never your own su).                                                                                                                                        | same                                                          |

### 6.2 Students and links

| Function                                                              | Access        | Guard  | What it does                                                                                                                                                                            | File                                                            |
| --------------------------------------------------------------------- | ------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `school_add_student(uuid, text)`                                      | authenticated | school | Invites an email to a branch; always `pending`. A waiting one is sent again; an enrolled one refused (`already_linked`).                                                                | `supabase/schemas/students/functions/school_students.sql`       |
| `school_add_students(uuid, text[])`                                   | authenticated | school | The same for a class at once, one answer per email.                                                                                                                                     | `supabase/schemas/students/functions/student_months.sql`        |
| `school_release_student(uuid)`                                        | authenticated | school | Ends an enrolment now (`released`); the learner keeps the pass.                                                                                                                         | `supabase/schemas/students/functions/school_students.sql`       |
| `school_enrol_self_joined(uuid)`                                      | authenticated | school | Takes a learner who joined by themselves on as the school's own: no self-enrolment fee from their next pass. Once; never staff.                                                         | `supabase/schemas/billing/functions/self_enrolment.sql`         |
| `school_cancel_student_invite(uuid)`                                  | authenticated | school | Withdraws a link that has not started (`cancelled`).                                                                                                                                    | same                                                            |
| `school_move_student_branch(uuid, uuid)`                              | authenticated | school | Moves an open link to another branch of the same school.                                                                                                                                | same                                                            |
| `school_resend_student_invite(uuid)`                                  | authenticated | admin  | Sends a waiting invite again and renews it.                                                                                                                                             | `supabase/schemas/students/functions/invite_resend.sql`         |
| `school_student_progress(uuid, uuid)`                                 | authenticated | school | Enrolled learners, by branch, with their figures from the progress tables (board on the school's track; signs, time and test from their own) and this school's pass (running or ended). | `supabase/schemas/progress/functions/school_progress_reads.sql` |
| `school_roster(uuid, uuid, text, text, text, integer, integer, text)` | authenticated | school | A page of enrolled learners, current or past (`p_when`): searched, filtered (inactive, stuck, ready, ending, ended, self_joined, invited), sorted, with the total.                      | `supabase/schemas/progress/functions/school_progress_reads.sql` |
| `school_student_detail(uuid, uuid)`                                   | authenticated | school | One learner's track in full; `not_found` outside the caller's school.                                                                                                                   | `supabase/schemas/progress/functions/school_progress_reads.sql` |
| `school_class_overview(uuid, uuid)`                                   | authenticated | school | The class at a glance: this week against last, branches, stuck levels, mistakes, minutes a week, alerts.                                                                                | `supabase/schemas/progress/functions/school_progress_reads.sql` |
| `learner_accept_school_link(uuid)`                                    | authenticated | self   | Rejoins a school whose pass still runs on the learner's track for it; otherwise `payment_required`.                                                                                     | `supabase/schemas/students/functions/learner_links.sql`         |
| `learner_decline_school_link(uuid)`                                   | authenticated | self   | The learner says no: a row in `school_invite_declines`; the link stays `pending` to the school.                                                                                         | same                                                            |
| `learner_leave_school(uuid)`                                          | authenticated | self   | The learner leaves a school (`left`); the pass goes on.                                                                                                                                 | `supabase/schemas/students/functions/student_months.sql`        |
| `my_school_invites()`                                                 | authenticated | self   | The schools waiting for the caller's confirmed email, not declined.                                                                                                                     | same                                                            |

Internal (service role or trigger only): `private.activate_link` (enrols,
called by `settle_payment`), `private.end_link`, `private.confirmed_user_id`,
`private.my_confirmed_email`
(`supabase/schemas/students/functions/link_lifecycle.sql`);
`private.accept_member_invites`
(`supabase/schemas/profiles/functions/match_pending_invites.sql`), run only
by `school_accept_member_invite` (signing up or confirming an email joins
nothing, owner 2026-11-30); `private.audit` (every change above writes its
row; [audit trail](../audit.md));
`private.link_is_current`, `private.refresh_link_pass_end` and their
triggers (`supabase/schemas/students/functions/current_students.sql`);
`private.set_school_owner` and `private.step_down_owner`
(`admin_schools.sql`); `private.assert_school_branches`;
`private.invite_resend`; `private.enforce_member_admin_limit` and
`private.enforce_invite_admin_limit` (triggers).

### 6.3 Profiles, media, liveries and sponsorship

| Function                                                                             | Access        | Guard  | What it does                                                                                 | File                                                     |
| ------------------------------------------------------------------------------------ | ------------- | ------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `school_update_profile(uuid, text, text, text, text, text, text, jsonb, text, text)` | authenticated | school | Sets the profile's words, contacts, socials and brand colours.                               | `supabase/schemas/schools/functions/school_profiles.sql` |
| `school_set_logo(uuid, text, jsonb, uuid)`                                           | service       | none   | Records a logo the server uploaded; returns the path it replaces.                            | same                                                     |
| `board_schools()`                                                                    | anon          | public | The manifest: every public school's profile, open branches, sponsoring flag and live livery. | `supabase/schemas/schools/functions/school_liveries.sql` |
| `admin_livery_draft_get(uuid)`                                                       | authenticated | admin  | Any livery shaped like a manifest entry, for `?livery=` preview.                             | same                                                     |
| `admin_publish_livery(uuid)`                                                         | authenticated | admin  | Makes a livery live and retires the one before.                                              | same                                                     |
| `admin_retire_livery(uuid)`                                                          | authenticated | admin  | Takes a live livery off the board.                                                           | same                                                     |
| `admin_set_sponsorship(uuid, date, date, text)`                                      | authenticated | admin  | Records a sponsorship period (Kenyan dates).                                                 | same                                                     |
| `admin_end_sponsorship(uuid)`                                                        | authenticated | admin  | Ends one today (Kenyan date).                                                                | same                                                     |

Pure CHECK helpers in `supabase/schemas/_private/media_checks.sql`:
`private.valid_media_path`, `valid_media_ref`, `valid_media_paths`,
`valid_paint`, `is_livery_path`, `valid_hex_colour`, `valid_socials`,
`valid_branch_hours`. `private.kenya_today()` and
`private.board_school_json` live beside `board_schools`.

### 6.4 Billing, passes and banks

| Function                                                                                                                                   | Access        | Guard        | What it does                                                                                                                                                                                                                                                                                 | File                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `my_entitlement()`                                                                                                                         | authenticated | self         | For the chosen track: tier, whether its pass runs and when it ends, the school livery, `writable`, `other_running`, the track ids, and waiting invites.                                                                                                                                      | `supabase/schemas/billing/functions/my_entitlement.sql`      |
| `my_tracks()`                                                                                                                              | authenticated | self         | The caller's tracks with school, pass end, running and chosen; the own track first.                                                                                                                                                                                                          | `supabase/schemas/billing/functions/learner_tracks.sql`      |
| `choose_track(uuid)`                                                                                                                       | authenticated | self         | The track the app loads from now on (an ended one opens read-only).                                                                                                                                                                                                                          | same                                                         |
| `pass_school_by_code(text)`                                                                                                                | authenticated | public       | A school's offer (name, price, DriveRush's percentage, open branches, logo, the caller's self-enrolment fee) from its code, if it is public and takes payments.                                                                                                                              | `supabase/schemas/billing/functions/passes.sql`              |
| `pass_school_search(text)`                                                                                                                 | authenticated | public       | The schools that take payments whose name or code matches (any letters; nothing typed lists the first by name; at most 8): name, code, towns, logo. No price.                                                                                                                                | `supabase/schemas/billing/functions/self_enrolment.sql`      |
| `my_pass_offers()`                                                                                                                         | authenticated | self         | The schools waiting for the caller (not declined or lapsed) and the ones they are enrolled with, if public and taking payments, each with its link, the learner's track there and DriveRush's percentage.                                                                                    | same                                                         |
| `start_pass_checkout(text, text, uuid, uuid)`                                                                                              | authenticated | self         | A pending payment with the amounts, shares, length and today's price (`private.current_price`) fixed here; refused (`pass_running`) while a pass runs on its track; a school pass needs an invite or enrolment link or a code, and a public school. Returns our reference.                   | same                                                         |
| `settle_payment(text, integer, numeric, jsonb)`                                                                                            | service       | none         | A verified payment paid; its pass on its track for the length fixed at checkout (a school's track made at the first payment, a copy of the board); one paid while another ran starts when it ends (`settled_while_running`); a school pass enrols the learner; the track chosen. Idempotent. | same                                                         |
| `fail_payment(text, jsonb)`                                                                                                                | service       | none         | A pending payment failed.                                                                                                                                                                                                                                                                    | same                                                         |
| `refund_payment(text, jsonb)`                                                                                                              | service       | none         | A payment refunded and its pass cancelled; the enrolment stays. Idempotent.                                                                                                                                                                                                                  | same                                                         |
| `school_pass_info(uuid)`                                                                                                                   | authenticated | school       | Code, price, the deal's percentage and its cut at that price, the minimum and whether the price is below it (`price_below_min`), readiness; the bank (live and waiting) to the owner and staff.                                                                                              | `supabase/schemas/billing/functions/school_passes.sql`       |
| `school_set_pass_price(uuid, integer)`                                                                                                     | authenticated | school       | The owner sets the price (`owns_open_school`; never staff).                                                                                                                                                                                                                                  | same                                                         |
| `school_earnings(uuid, uuid)`                                                                                                              | authenticated | school       | Settled payments through the school; admins see their branches.                                                                                                                                                                                                                              | same                                                         |
| `school_request_bank(uuid, uuid, text, text, text)`                                                                                        | service       | none         | Records the owner's bank as waiting; returns the earlier request's subaccount to switch off.                                                                                                                                                                                                 | same                                                         |
| `admin_review_bank(uuid, boolean, text)`                                                                                                   | authenticated | admin        | Approve (goes live) or turn down with a note; returns the subaccount to switch off.                                                                                                                                                                                                          | same                                                         |
| `admin_set_school_payments(uuid, text, text, text, text, boolean)`                                                                         | authenticated | admin        | The pass code, and a checked bank live at once (a bank: su only).                                                                                                                                                                                                                            | same                                                         |
| `admin_set_school_deal(uuid, integer, date, integer, text)`                                                                                | authenticated | admin        | A new deal: DriveRush's percentage of the price (10 to 50) from a day (today or later) for some months, with a note; audited (`deal_set`).                                                                                                                                                   | `supabase/schemas/billing/functions/school_deals.sql`        |
| `admin_mark_deal_notified(uuid)`                                                                                                           | authenticated | admin        | The deal's notice (email and PDF) went out; once.                                                                                                                                                                                                                                            | same                                                         |
| `school_acknowledge_deal(uuid)`                                                                                                            | authenticated | school       | The owner read the deal (owner only, never staff); once, audited (`deal_acknowledged`).                                                                                                                                                                                                      | same                                                         |
| `admin_list_bank_requests()`                                                                                                               | authenticated | admin        | Banks waiting for review, oldest first.                                                                                                                                                                                                                                                      | same                                                         |
| `admin_list_payments(text, text, integer, integer, uuid)`                                                                                  | authenticated | admin        | One page of every payment, searched and filtered.                                                                                                                                                                                                                                            | same                                                         |
| `admin_payment_totals()`                                                                                                                   | authenticated | admin        | This month's and last month's money (Kenyan calendar).                                                                                                                                                                                                                                       | same                                                         |
| `pass_prices()`                                                                                                                            | anon          | public       | DriveRush's own passes: length, list price, today's price and the live offer.                                                                                                                                                                                                                | `supabase/schemas/billing/functions/pricing.sql`             |
| `admin_set_plan_price(text, integer)`                                                                                                      | authenticated | su           | An own pass's list price; audited (`private.platform_audit`).                                                                                                                                                                                                                                | same                                                         |
| `admin_create_price_offer(text, integer, text, timestamptz, timestamptz)`                                                                  | authenticated | su           | An offer on an own pass: below its list price, one live or scheduled per pass; audited.                                                                                                                                                                                                      | same                                                         |
| `admin_stop_price_offer(uuid)`                                                                                                             | authenticated | su           | Stops an offer (`stopped_at`); audited.                                                                                                                                                                                                                                                      | same                                                         |
| `admin_set_school_pass_terms(integer, integer, integer, integer, integer)`                                                                 | authenticated | su           | The self-enrolment fee and its Paystack cover, a new school's deal (`default_percent`, 10 to 50), the lowest school price (`min_school_price_kes`, 50 to 5,000), a deal's months; audited.                                                                                                   | same                                                         |
| `admin_grant_time(uuid, integer, integer, text)`                                                                                           | authenticated | su           | Free time (months, days, a note) on a learner's own track after what runs (source `grant`); audited.                                                                                                                                                                                         | same                                                         |
| `admin_send_free_pass(text, text, integer, text)`, `admin_resend_free_pass(uuid)`, `admin_withdraw_free_pass(uuid)`, `admin_free_passes()` | authenticated | su           | Free passes by email: send one (email, name, 1 to 12 months, a note), send it again, withdraw it, list them all; audited.                                                                                                                                                                    | `supabase/schemas/billing/functions/free_passes.sql`         |
| `free_pass_for_me(uuid)`, `accept_free_pass(uuid)`                                                                                         | authenticated | public, self | A free pass as its page shows it to the caller, and starting it: only the invite's confirmed email; free time on the own track; audited.                                                                                                                                                     | same                                                         |
| `record_acquisition(...)`                                                                                                                  | authenticated | self         | The learner's first tagged visit (the `dr_src` cookie), saved once at `/welcome`; a second call changes nothing.                                                                                                                                                                             | `supabase/schemas/profiles/functions/record_acquisition.sql` |

Internal: `private.own_pass_codes`, `private.current_price` (an offer live now, else the list price) (`pricing.sql`); `private.platform_audit` and the append-only trigger `private.platform_audit_append_only` (`supabase/schemas/audit/functions/platform_audit.sql`);
`private.school_min_price(uuid)`, `private.new_pass_code` (`school_passes.sql`);
`private.current_deal`, `private.deal_percent` (the deal's percentage, else the plan's `default_percent`), `private.percent_of` (a percentage of a price, rounded down), `private.deal_cut_kes` (DriveRush's cut of a price in shillings), `private.set_school_deal`
(`school_deals.sql`);
`private.track_stores`, `private.ensure_own_track`, `private.chosen_track_id`,
`private.track_running`, `private.track_pass_ends_at`,
`private.copy_track_progress` and `private.can_write_progress` (the
`learner_progress` write policy) in `learner_tracks.sql`.

### 6.5 Ledger

| Function                                                                            | Access        | Guard  | What it does                                                                                    | File                                                    |
| ----------------------------------------------------------------------------------- | ------------- | ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `admin_post_adjustment(uuid, date, text, jsonb)`                                    | authenticated | su     | A balanced adjusting entry with a reason, never in a closed month.                              | `supabase/schemas/ledger/functions/ledger_admin.sql`    |
| `admin_reverse_entry(uuid, text)`                                                   | authenticated | su     | Reverses an entry today, once; a reversal is never reversed.                                    | same                                                    |
| `admin_close_period(date, text)`                                                    | authenticated | su     | Closes a month that is over.                                                                    | same                                                    |
| `admin_reopen_period(date, text)`                                                   | authenticated | su     | Reopens a closed month with a reason.                                                           | same                                                    |
| `ledger_trial_balance(uuid, date)`                                                  | authenticated | public | A book's trial balance on a date (row level security picks the book).                           | same                                                    |
| `ledger_monthly(uuid, date, date)`                                                  | authenticated | public | A book's debits and credits per account per month.                                              | same                                                    |
| `school_statement(uuid, text)`                                                      | authenticated | public | A school's month on its Money page in one read (owner, 2026-12-09).                             | school dashboard (session)                              |
| `finance_overview(text)`                                                            | authenticated | public | DriveRush's month on the Finance overview in one read.                                          | DriveRush console (session)                             |
| `money_now(uuid)`                                                                   | authenticated | public | A book today: paid to the bank so far, what Paystack owes, the last payout (null: DriveRush's). | school dashboard, console (session)                     |
| `school_earnings_totals(uuid)`                                                      | authenticated | school | A school's earnings this month and last (Nairobi), for its tiles.                               | school dashboard, console (session)                     |
| `ledger_recognise(date)`                                                            | service       | none   | Nightly: what running passes earned, from unearned to revenue.                                  | `supabase/schemas/ledger/functions/ledger_postings.sql` |
| `ledger_record_settlement(text, text, numeric, numeric, date, text, text[], jsonb)` | service       | none   | Nightly: records a Paystack payout once and posts it.                                           | same                                                    |

Internal: `private.post_entry` (the one way in), `ledger_platform_book`,
`ledger_school_book`, `ledger_seed_chart`, `ledger_period_open`,
`ledger_entry_date`, `nairobi_date`, `owns_ledger_book`
(`supabase/schemas/ledger/functions/ledger_core.sql`);
`ledger_post_sale`, `ledger_open_schedule`, `ledger_post_refund`
(`ledger_postings.sql`); triggers `ledger_check_balanced`,
`ledger_immutable`, `ledger_on_payment`, `ledger_on_subscription`
(`supabase/schemas/ledger/triggers/ledger_triggers.sql`).

### 6.6 Realtime, auth and other helpers

| Function                                                                                       | Kind      | What it does                                                                                | File                                                               |
| ---------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `private.broadcast_school_change()`                                                            | trigger   | Sends `school:<id>` (and `console` for money) a message naming the table and the operation. | `supabase/schemas/realtime/school_broadcasts.sql`                  |
| `custom_access_token_hook(jsonb)`                                                              | auth hook | Adds `user_role` to the token, `user` on a code session.                                    | `supabase/schemas/profiles/functions/custom_access_token_hook.sql` |
| `private.handle_new_user()`                                                                    | trigger   | A new account's profile and `user` role; matches invites if it arrives confirmed.           | `supabase/schemas/profiles/functions/handle_auth_users.sql`        |
| `private.handle_auth_user_updated()`                                                           | trigger   | An email confirmed or changed: the profile follows and invites match.                       | same                                                               |
| `private.signed_in_for_staff()`                                                                | helper    | The staff session rule.                                                                     | `supabase/schemas/_private/signed_in_for_staff.sql`                |
| `private.is_local_stack()`                                                                     | helper    | Whether this is a CLI stack; the demo seed refuses to run otherwise.                        | `supabase/schemas/_private/local_stack.sql`                        |
| `private.nairobi_day_start`, `private.student_invite_daily_cap`, `private.checkout_hourly_cap` | helper    | The day and the caps in section 4.                                                          | `supabase/schemas/_private/limits.sql`                             |
| `private.set_updated_at()`                                                                     | trigger   | Keeps `updated_at` on the tables that have one.                                             | `supabase/schemas/_private/set_updated_at.sql`                     |

## 7. Error tokens

Business rules raise SQLSTATE `P0001` with a token, a refusal `42501`
(`forbidden`), a missing row `P0002` (`not_found`). The sentence a person
reads is `reasonFor` in `app/database/result.ts`; change the wording there.

| Token                                                                                                                                                                                | Raised when                                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin_limit`                                                                                                                                                                        | the school has its full count of admins                                                                                                             |
| `already_owner`, `not_admin`, `invalid_branches`                                                                                                                                     | the team: owner already, not an admin of this school, no branch of this school                                                                      |
| `school_inactive`, `branch_inactive`                                                                                                                                                 | the school is not `active` (or is archived, for a hand-over); the branch is closed                                                                  |
| `already_linked`, `not_pending`, `not_active`, `not_open`                                                                                                                            | a student link in the wrong state for the change                                                                                                    |
| `invite_expired`, `invite_limit`, `resend_too_soon`, `resend_limit`                                                                                                                  | an invite lapsed, today's cap, a send too soon, too many sends                                                                                      |
| `payment_required`                                                                                                                                                                   | a learner tried to rejoin a school with no pass running there: they pay instead                                                                     |
| `too_many_emails`, `no_emails`                                                                                                                                                       | "Add many" with too many or none                                                                                                                    |
| `invalid_status`, `hand_over_first`                                                                                                                                                  | `setup` asked for, or a set-up school's status changed before the hand-over                                                                         |
| `cannot_revoke_user`, `cannot_revoke_own_su`                                                                                                                                         | revoking `user`, or your own su                                                                                                                     |
| `email_unconfirmed`, `unknown_plan` (the retired extension too), `pass_running`, `bad_invite`, `bad_code`, `branch_required`, `too_many_tries`                                       | starting a checkout; `pass_running`: a pass still runs on that track                                                                                |
| `bad_price`, `bad_label`, `bad_window`, `offer_overlaps`, `bad_terms`, `bad_length`, `bad_note`                                                                                      | the su's pricing: a list or offer price, an offer's label, days or overlap, the school pass's terms, free time's length or note                     |
| `price_below_min`, `price_out_of_range`, `payments_not_set_up`                                                                                                                       | a school price under the minimum, or a school that cannot take payments                                                                             |
| `percent_out_of_range`, `bad_term`, `deal_backdated`                                                                                                                                 | a school's deal: a percentage outside 10% to 50%, a term outside 1 to 24 months, a start in the past or over a year away                            |
| `bank_limit`, `nothing_to_review`, `deal_not_accepted`, `school_not_taking_students`                                                                                                 | 5 banks sent today; none to review or withdraw; the owner has not accepted the deal in force (adds), or the school takes no new students (checkout) |
| `amount_mismatch`, `not_settled`, `no_payer`, `refunded`                                                                                                                             | the payment flow and refunds                                                                                                                        |
| `ledger_unbalanced`, `ledger_immutable`, `period_closed`, `month_not_over`, `not_closed`, `reason_required`, `future_date`, `unknown_account`, `bad_line`, `cannot_reverse_reversal` | the books                                                                                                                                           |
| `unknown_subaccount`                                                                                                                                                                 | the daily payout import met a subaccount that is no school's                                                                                        |
| `invalid_kind`                                                                                                                                                                       | a logo that is neither `logo` nor `logo_mono`                                                                                                       |

## 8. Routes

All in `app/routes.ts`. Dashboards render on request behind `privatePage`
(`app/lib/auth/private-page.server.ts`).

### 8.1 School dashboard (`/school`)

The frame `app/routes/layouts/school-layout.tsx` reads everything once
(`loadSchool` in `app/lib/school/load.server.ts`); pages have no loader and
read it with `useSchool()` (`app/lib/school/use-school.tsx`). The Activity
page and a student's page read their own. Every action opens with
`requireUser` and hands to `schoolAction`. The frame's top bar has the
school switcher (`app/components/school/school-switcher.tsx`, the
`switcher` prop of `DashShell`) and the bell.

| Path under `/school/:schoolId`    | File                                      | Who              | Purpose                                                                                                                                                                                               |
| --------------------------------- | ----------------------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/school` (no id)                 | `app/routes/school-home.tsx`              | anyone signed in | Invitations first (Accept, Decline), then the person's schools; with nothing to answer, straight to the one used last (cookie `dr_school`, `app/lib/school/last-school.server.ts`); `?all` lists them |
| (index)                           | `app/routes/school/overview.tsx`          | owner, admin     | "Get your school ready", what needs you, the numbers                                                                                                                                                  |
| `students`                        | `app/routes/school/students.tsx`          | owner, admin     | The school's current students in every branch, with their progress on the school's track and its pass; "Past students" with `when=past`                                                               |
| `students/:linkId`                | `app/routes/school/student.tsx`           | owner, admin     | One student's practice and their history (`school_student_history`)                                                                                                                                   |
| `students.csv`                    | `app/routes/school/students-export.ts`    | owner, admin     | The roster as a CSV file (the same filters, `when` included)                                                                                                                                          |
| `activity`                        | `app/routes/school/activity.tsx`          | owner, admin     | The audit trail: the owner all of it, an admin their own actions                                                                                                                                      |
| `invites`                         | `app/routes/school/invites.tsx`           | owner, admin     | Every invite and its status (waiting with its last day, expired, accepted, declined, withdrawn); the team's for the owner; Email again                                                                |
| `students/add`                    | `app/routes/school/student-add.tsx`       | owner, admin     | Modal: invite one email to a branch                                                                                                                                                                   |
| `students/add-many`               | `app/routes/school/students-add-many.tsx` | owner, admin     | Modal: up to a class of emails to one branch                                                                                                                                                          |
| `students/:linkId/:verb`          | `app/routes/school/student-change.tsx`    | owner, admin     | Modal: `move`, `release`, `withdraw`                                                                                                                                                                  |
| `passes`                          | `app/routes/school/passes.tsx`            | owner, admin     | Code and link, price, bank, earnings                                                                                                                                                                  |
| `passes/price`                    | `app/routes/school/pass-price.tsx`        | owner            | Modal: the price                                                                                                                                                                                      |
| `passes/bank`                     | `app/routes/school/pass-bank.tsx`         | owner            | Modal: send the bank for review                                                                                                                                                                       |
| `money`                           | `app/routes/school/money.tsx`             | owner            | The month's statement from the school's book                                                                                                                                                          |
| `team`                            | `app/routes/school/team.tsx`              | owner, admin     | Owner, admins, invites, invites declined in the last 30 days; admins read the team only                                                                                                               |
| `team/add`                        | `app/routes/school/admin-add.tsx`         | owner            | Modal: add an admin                                                                                                                                                                                   |
| `team/invites/:inviteId/withdraw` | `app/routes/school/invite-withdraw.tsx`   | owner            | Modal: withdraw an admin invite                                                                                                                                                                       |
| `team/:memberId/:verb`            | `app/routes/school/admin-change.tsx`      | owner            | Modal: `branches` or `remove`                                                                                                                                                                         |
| `branches`                        | `app/routes/school/branches.tsx`          | owner, admin     | Every branch with its people; admins read only                                                                                                                                                        |
| `branches/add`                    | `app/routes/school/branch-add.tsx`        | owner            | Modal: add a branch                                                                                                                                                                                   |
| `branches/:branchId/edit`         | `app/routes/school/branch-edit.tsx`       | owner            | Modal: rename, move, close, reopen                                                                                                                                                                    |
| `profile`                         | `app/routes/school/profile.tsx`           | owner            | What learners read, logos, branch details                                                                                                                                                             |
| `profile/edit`                    | `app/routes/school/profile-edit.tsx`      | owner            | Modal: words, contacts, socials, colours                                                                                                                                                              |
| `profile/logo/:kind`              | `app/routes/school/profile-logo.tsx`      | owner            | Modal: `logo` or `logo_mono`                                                                                                                                                                          |
| `profile/branches/:branchId`      | `app/routes/school/profile-branch.tsx`    | owner            | Modal: address, map pin, phone, hours                                                                                                                                                                 |

### 8.2 Console (`/console`)

The frame `app/routes/layouts/console-layout.tsx` (side menu from
`app/lib/console/nav.ts`); its middleware asks `consoleGate` once per
request (`consoleGateMiddleware`) and each page's loader reads the answer
with `consoleGateOf`. One school is the layout route
`app/routes/console/school.tsx`, read with `useConsoleSchool()`
(`app/lib/console/use-console-school.ts`).

| Path under `/console`                         | File                                                                                 | Who   | Purpose                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------ | ----- | ------------------------------------------------------------------- |
| (index)                                       | `app/routes/console/overview.tsx`                                                    | staff | What is waiting, the numbers, this month's money                    |
| `schools`                                     | `app/routes/console/schools.tsx`                                                     | staff | Every school, searched and filtered in the address                  |
| `schools/new`                                 | `app/routes/console/school-new.tsx`                                                  | staff | Modal: a new school (no email: `setup`)                             |
| `schools/:schoolId` (index)                   | `app/routes/console/school-setup-index.tsx` in `app/routes/console/school-setup.tsx` | staff | Set-up: what is done and left                                       |
| `schools/:schoolId/hand-over`                 | `app/routes/console/school-hand-over.tsx`                                            | staff | Modal: give it to its owner                                         |
| `schools/:schoolId/status`                    | `app/routes/console/school-status.tsx`                                               | staff | Modal: active, suspended, archived                                  |
| `schools/:schoolId/livery`                    | `app/routes/console/school-livery.tsx`                                               | staff | Its liveries                                                        |
| `schools/:schoolId/livery/upload`             | `app/routes/console/school-livery-upload.tsx`                                        | staff | Modal: upload a livery folder as a draft                            |
| `schools/:schoolId/livery/:liveryId/:verb`    | `app/routes/console/school-livery-confirm.tsx`                                       | staff | Modal: `publish`, `retire`, `delete`                                |
| `schools/:schoolId/payments`                  | `app/routes/console/school-payments.tsx`                                             | staff | Code, price, bank, a bank waiting, earnings                         |
| `schools/:schoolId/payments/review/:decision` | `app/routes/console/school-bank-review.tsx`                                          | staff | Modal: `approve` or `decline` with a reason                         |
| `schools/:schoolId/payments/code`             | `app/routes/console/school-code.tsx`                                                 | staff | Modal: the pass code                                                |
| `schools/:schoolId/payments/bank`             | `app/routes/console/school-bank.tsx`                                                 | su    | Modal: set a checked bank, live at once                             |
| `schools/:schoolId/sponsorship`               | `app/routes/console/school-sponsorship.tsx`                                          | staff | When its cars take turns                                            |
| `schools/:schoolId/sponsorship/new`           | `app/routes/console/school-sponsorship-new.tsx`                                      | staff | Modal: a new period                                                 |
| `schools/:schoolId/profile` (and its modals)  | `app/routes/console/school-profile.tsx`                                              | staff | The owner's profile panel and modals                                |
| `schools/:schoolId/branches` (and its modals) | `app/routes/console/school-branches.tsx`                                             | staff | The owner's branch list and modals                                  |
| `schools/:schoolId/team` (and its modals)     | `app/routes/console/school-team.tsx`                                                 | staff | The owner's team list and modals                                    |
| `schools/:schoolId/students`                  | `app/routes/console/school-students.tsx`                                             | staff | Read only                                                           |
| `schools/:schoolId/activity`                  | `app/routes/console/school-activity.tsx`                                             | staff | The school's whole audit trail                                      |
| `payments`                                    | `app/routes/console/payments.tsx`                                                    | staff | Banks to check, month totals, every payment                         |
| `payments/:paymentId/refund`                  | `app/routes/console/payment-refund.tsx`                                              | su    | Modal: refund one of DriveRush's own passes                         |
| `finance`                                     | `app/routes/console/finance.tsx`, `app/routes/console/finance-overview.tsx`          | staff | The books: the month on accrual                                     |
| `finance/journal`                             | `app/routes/console/finance-journal.tsx`                                             | staff | Every entry with its lines                                          |
| `finance/journal/adjust`                      | `app/routes/console/finance-adjust.tsx`                                              | su    | Modal: an adjusting entry                                           |
| `finance/journal/:entryId/reverse`            | `app/routes/console/finance-reverse.tsx`                                             | su    | Modal: reverse an entry                                             |
| `finance/accounts`                            | `app/routes/console/finance-accounts.tsx`                                            | staff | One account's ledger with a running balance                         |
| `finance/statements`                          | `app/routes/console/finance-statements.tsx`                                          | staff | Trial balance, income statement, balance sheet                      |
| `finance/payouts`                             | `app/routes/console/finance-payouts.tsx`                                             | staff | Paystack payouts checked against their sales                        |
| `finance/periods`                             | `app/routes/console/finance-periods.tsx`                                             | staff | Accounting months                                                   |
| `finance/periods/:month/:verb`                | `app/routes/console/finance-period.tsx`                                              | su    | Modal: `close` or `reopen`                                          |
| `staff`                                       | `app/routes/console/staff.tsx`                                                       | su    | Who holds a staff role                                              |
| `staff/grant`                                 | `app/routes/console/staff-grant.tsx`                                                 | su    | Modal: add staff                                                    |
| `pricing`                                     | `app/routes/console/pricing.tsx`                                                     | su    | Own pass prices, offers, school pass terms, DriveRush's audit trail |
| `pricing/price/:code`                         | `app/routes/console/pricing-price.tsx`                                               | su    | Modal: an own pass's list price                                     |
| `pricing/offer`                               | `app/routes/console/pricing-offer.tsx`                                               | su    | Modal: a new offer                                                  |
| `pricing/offer/:offerId/stop`                 | `app/routes/console/pricing-offer-stop.tsx`                                          | su    | Modal: stop an offer                                                |
| `pricing/terms`                               | `app/routes/console/pricing-terms.tsx`                                               | su    | Modal: the school pass's terms                                      |
| `learners/:userId/free-time`                  | `app/routes/console/learner-free-time.tsx`                                           | su    | Modal: give a learner free time                                     |
| `free-passes`                                 | `app/routes/console/free-passes.tsx`                                                 | su    | Free passes emailed to testers                                      |
| `free-passes/new`                             | `app/routes/console/free-passes-new.tsx`                                             | su    | Modal: send a free pass                                             |
| `free-passes/:inviteId/withdraw`              | `app/routes/console/free-passes-withdraw.tsx`                                        | su    | Modal: withdraw a waiting free pass                                 |

The profile, branch and team modals under a console school are the
dashboard's own files (`app/routes/school/profile-edit.tsx` and the rest)
with console route ids, fed through `SchoolScopeProvider`.

### 8.3 Public and learner pages

| Path                                 | File                                           | Purpose                                                                                                                                                                                                                                                        |
| ------------------------------------ | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/driving-schools-kenya`             | `app/routes/driving-schools-kenya.tsx`         | The guide to Kenyan driving schools; schools on DriveRush marked with their tagline                                                                                                                                                                            |
| `/driving-schools-kenya/:slug`       | `app/routes/driving-school.tsx`                | One school; a school on DriveRush adds "From the school" and its branches on a map (`app/components/school/branch-map.tsx`, `app/lib/school/public-profile.ts`); a fully set-up school has a page even unresearched, with its cars (`app/lib/school-pages.ts`) |
| `/pass`                              | `app/routes/pass.tsx`                          | Buy a pass: on your own (a month or three, at today's offer), through a school (`?invite=` shows only that school, `?code=`), renew once a pass ends; `rejoin` for a school whose pass still runs                                                              |
| `/start`                             | `app/routes/start.tsx`                         | The ads' landing page (noindex, not in the sitemap)                                                                                                                                                                                                            |
| `/pass/done`                         | `app/routes/pass-done.tsx`                     | Paystack's return: verify, settle, show the result                                                                                                                                                                                                             |
| `/free-pass/:inviteId`               | `app/routes/free-pass.tsx`                     | A free pass's email lands here: the person it was sent to starts their months; anyone else is told it went to another email                                                                                                                                    |
| `/account/schools`                   | `app/routes/account-schools.tsx`               | A learner's schools and passes: Join (to `/pass?invite=`), No thanks, Leave, and which pass to play (`MyPasses`)                                                                                                                                               |
| `/account/notifications`             | `app/routes/account-notifications.tsx`         | Every notification, by school, marked read ([notifications](../notifications.md))                                                                                                                                                                              |
| `/account/notifications/settings`    | `app/routes/account-notification-settings.tsx` | How much of each school the person hears, and In the app and Email per kind                                                                                                                                                                                    |
| `/account/notifications/stop`        | `app/routes/account-notification-stop.tsx`     | A notification email's signed "Stop these emails" link: opening changes nothing; one tap turns that kind's email off                                                                                                                                           |
| `/account/notifications/unsubscribe` | `app/routes/account-email-unsubscribe.tsx`     | Every email's signed "Unsubscribe from all emails" button: opening changes nothing; one tap stops every email to that address but a school's deal and bank; "Turn emails back on" undoes it                                                                    |

### 8.4 Resource routes

| Path                     | File                                  | What                                                                                                                  |
| ------------------------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `/api/board-schools`     | `app/routes/api/board-schools.ts`     | GET the manifest, CDN-cached                                                                                          |
| `/api/me/school-invites` | `app/routes/api/me.school-invites.ts` | GET the learner's invites and enrolments; POST `decline`, `leave`                                                     |
| `/api/me/tracks`         | `app/routes/api/me.tracks.ts`         | POST `choose` (`ChooseTrackSchema`): the track the app loads                                                          |
| `/api/pass-offer`        | `app/routes/api/pass-offer.ts`        | GET today's own pass prices and live offer (`pass_prices()`), for the offer banner                                    |
| `/api/me/places`         | `app/routes/api/me.places.ts`         | The account menu's and the switcher's list: the console, the person's schools with unread counts, invitations waiting |
| `/api/me/notifications`  | `app/routes/api/me.notifications.ts`  | GET the bell's page and unread counts; POST marks read                                                                |

## 9. Action intents

Every form posts an `intent` (`readFormIntent`); the schemas are in
`app/schemas/`. How forms and inline actions are built:
[forms-and-data.md](../forms-and-data.md).

### 9.1 School dashboard (`schoolAction` in `app/lib/school/action.server.ts`)

| Intent                  | Kind   | Calls                                              | Staff may |
| ----------------------- | ------ | -------------------------------------------------- | --------- |
| `add-student`           | form   | `school_add_student`                               | no        |
| `add-students`          | form   | `school_add_students`                              | no        |
| `release-student`       | inline | `school_release_student`                           | no        |
| `cancel-student`        | inline | `school_cancel_student_invite`                     | no        |
| `resend-student`        | inline | `school_resend_student_invite`                     | no        |
| `move-student`          | inline | `school_move_student_branch`                       | no        |
| `leave-school`          | form   | `school_leave_as_admin` (admins only)              | no        |
| `add-admin`             | form   | `school_add_admin`                                 | yes       |
| `set-admin-branches`    | form   | `school_set_admin_branches`                        | yes       |
| `remove-admin`          | inline | `school_remove_admin`                              | yes       |
| `cancel-invite`         | inline | `school_cancel_member_invite`                      | yes       |
| `resend-invite`         | inline | `school_resend_member_invite` (refused in set-up)  | yes       |
| `add-branch`            | form   | `school_create_branch`                             | yes       |
| `update-branch`         | form   | `school_update_branch`                             | yes       |
| `update-branch-details` | form   | `school_update_branch_details`                     | yes       |
| `update-profile`        | form   | `school_update_profile`                            | yes       |
| `upload-logo`           | form   | `uploadSchoolLogo` then `school_set_logo` (server) | yes       |
| `set-pass-price`        | form   | `school_set_pass_price`                            | no        |
| `acknowledge-deal`      | inline | `school_acknowledge_deal` (the owner)              | no        |
| `request-bank`          | form   | Paystack subaccount, then `school_request_bank`    | no        |

"Staff may" is `STAFF_INTENTS` in the same file. Every other intent from
staff is refused before the database is asked. A `suspended` or `archived`
school's own people are refused every intent.

### 9.2 Console (`consoleAction` in `app/lib/console/action.server.ts`)

| Intent                                                                                            | Kind   | Calls                                                                                                                                                                                         | Who   |
| ------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `create-school`                                                                                   | form   | `admin_create_school` (with its first deal; it queues the owner's invite and the deal)                                                                                                        | staff |
| `hand-over`                                                                                       | form   | `admin_hand_over_school` (it queues the held invites, the owner's and the deal)                                                                                                               | staff |
| `set-status`                                                                                      | inline | `admin_set_school_status`                                                                                                                                                                     | staff |
| `save-livery-draft`                                                                               | form   | insert into `school_liveries` (a draft, under RLS); answers its id                                                                                                                            | staff |
| `publish-livery`                                                                                  | inline | `admin_publish_livery`                                                                                                                                                                        | staff |
| `retire-livery`                                                                                   | inline | `admin_retire_livery`                                                                                                                                                                         | staff |
| `delete-livery`                                                                                   | inline | delete from `school_liveries` (never the live one)                                                                                                                                            | staff |
| `set-sponsorship`                                                                                 | form   | `admin_set_sponsorship`                                                                                                                                                                       | staff |
| `end-sponsorship`                                                                                 | inline | `admin_end_sponsorship`                                                                                                                                                                       | staff |
| `set-pass-code`                                                                                   | form   | `admin_set_school_payments` with no subaccount                                                                                                                                                | staff |
| `review-bank`                                                                                     | form   | `admin_review_bank`, then the old subaccount switched off                                                                                                                                     | staff |
| `set-deal`                                                                                        | form   | `admin_set_school_deal` (it queues the deal to the owner)                                                                                                                                     | staff |
| `set-up-payments`                                                                                 | form   | Paystack subaccount, then `admin_set_school_payments`                                                                                                                                         | su    |
| `refund-payment`                                                                                  | form   | Paystack refund (`ledgerAction`, `app/lib/ledger/action.server.ts`)                                                                                                                           | su    |
| `post-adjustment`                                                                                 | form   | `admin_post_adjustment`                                                                                                                                                                       | su    |
| `reverse-entry`                                                                                   | form   | `admin_reverse_entry`                                                                                                                                                                         | su    |
| `close-period`                                                                                    | form   | `admin_close_period`                                                                                                                                                                          | su    |
| `reopen-period`                                                                                   | form   | `admin_reopen_period`                                                                                                                                                                         | su    |
| `grant-role`                                                                                      | form   | `grant_platform_role` (the database checks su)                                                                                                                                                | su    |
| `revoke-role`                                                                                     | inline | `revoke_platform_role`                                                                                                                                                                        | su    |
| `set-plan-price`, `create-price-offer`, `stop-price-offer`, `set-school-pass-terms`, `grant-time` | form   | `admin_set_plan_price`, `admin_create_price_offer`, `admin_stop_price_offer`, `admin_set_school_pass_terms`, `admin_grant_time` (`pricingAction`, `app/lib/console/pricing-action.server.ts`) | su    |
| `send-free-pass`, `resend-free-pass` (inline), `withdraw-free-pass`                               | form   | `admin_send_free_pass`, `admin_resend_free_pass`, `admin_withdraw_free_pass` (`pricingAction`)                                                                                                | su    |

The console's school tabs post the dashboard's intents too (profile,
branches, team): those go to `schoolAction`, limited by `STAFF_INTENTS`.

### 9.3 Learner and account

| Where                                | Intent                                                                   | Calls                                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `/pass`                              | `buy` (`BuyPassSchema`, with `linkId` or `schoolCode` for a school pass) | the `payments` function's `/checkout` (`startCheckout`, `app/database/billing/paystack-changes.ts`): `start_pass_checkout`, then Paystack |
| `/pass`                              | `rejoin`                                                                 | `learner_accept_school_link`                                                                                                              |
| `/api/me/school-invites`             | `decline`, `leave`                                                       | `learner_decline_school_link`, `learner_leave_school`                                                                                     |
| `/api/me/tracks`                     | `choose`                                                                 | `choose_track`                                                                                                                            |
| `/school`                            | `accept`, `decline`                                                      | `school_accept_member_invite`, `school_decline_member_invite`                                                                             |
| `/account/notifications/settings`    | `set-pref`, `set-scope`                                                  | `set_notification_preference`, `set_notification_scope`                                                                                   |
| `/account/notifications/stop`        | `stop-email` (or a mail app's one-click POST)                            | `stop_notification_email` (service role, after the signed token is checked)                                                               |
| `/account/notifications/unsubscribe` | `unsubscribe` (or a mail app's one-click POST)                           | `set_link_emails` (service role, after the signed token is checked)                                                                       |

## 10. Emails

Three kinds of email go out, none from the site (owner, 2026-12-09):

- **DriveRush's own**, below: queued by the database function that makes
  the change (`private.queue_email`, in the same transaction), sent seconds
  later by the Edge Function `notification-emails`, worded in
  `supabase/functions/_shared/emails/messages.ts` and rendered by
  `outbound.ts` ([notifications](../notifications.md#driverushs-own-emails)).
  A failed send is tried again and never undoes the change.
- **Notification emails**, sent from a queue by the same function when a
  person's email switch is on: a bank to check, a student who joined, a
  pass ending and the rest ([notifications](../notifications.md)).
- **Sign-in and reset codes**, Supabase Auth's (`supabase/templates/`).

| Kind                             | To                   | When                                                                                                                             | Queued by                                                                      |
| -------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `owner_invite`                   | the new owner        | a school created with an owner email; a hand-over (with what is done and left, the first time); "Email again" on an owner invite | `admin_create_school`, `admin_hand_over_school`, `school_resend_member_invite` |
| `admin_invite`                   | the admin            | invited (not while in set-up): the email asks them to accept; "Email again"; every held admin at the first hand-over             | `school_add_admin`, `school_resend_member_invite`, `admin_hand_over_school`    |
| `admin_removed`                  | the admin            | removed (not while in set-up)                                                                                                    | `school_remove_admin`                                                          |
| `invite_withdrawn`               | the student or admin | a waiting invite withdrawn (an admin's only if it was sent)                                                                      | `school_cancel_student_invite`, `school_cancel_member_invite`                  |
| `student_invite`                 | the student          | added, in a class, or "Email again"; never to a learner who said no. Its button is `/pass?invite=<linkId>`                       | `school_add_student`, `school_resend_student_invite`                           |
| `student_released`               | the student          | released                                                                                                                         | `school_release_student`                                                       |
| `bank_decision`                  | the owner            | staff approved or turned down the bank (its notification kinds' email is off by default, so this is the one email)               | `admin_review_bank`                                                            |
| `bank_change`                    | every owner          | an owner sent a bank (DriveRush checks it first), or the su set a new bank (live now); the masked label only, with the time      | `school_request_bank`, `admin_set_school_payments`                             |
| `deal_notice`                    | the owner            | the school's first deal and every change, the agreement PDF attached                                                             | `admin_create_school`, `admin_hand_over_school`, `admin_set_school_deal`       |
| `welcome_learner`                | the learner          | onboarded (not when a team invite waits for them)                                                                                | `complete_onboarding`                                                          |
| `welcome_owner`, `welcome_admin` | the new member       | accepted a team invite                                                                                                           | `school_accept_member_invite`                                                  |

Staff hear about a bank to check through the `bank_to_check` notification
kind (in the app and by email), not a fixed address.

## 11. Realtime

Topics, triggers and the read policy: `supabase/schemas/realtime/school_broadcasts.sql`.
The listener: `useLiveRevalidate` (`app/lib/realtime/use-live-revalidate.ts`).

| Topic         | Who may listen                       | Sent when                                                                                                                                                                   | Listened to by                                                          |
| ------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `school:<id>` | the school's owner and admins; staff | `payments` status changes; any change to `school_student_links`, `school_members`, `school_member_invites`; insert or update of `school_payment_settings` or `school_deals` | `app/routes/layouts/school-layout.tsx`, `app/routes/console/school.tsx` |
| `console`     | staff                                | `payments` status changes; insert or update of `school_payment_settings`                                                                                                    | `app/routes/layouts/console-layout.tsx`                                 |
| `user:<id>`   | that person only                     | event `progress` (another phone saved) and event `notification` (`private.notify`)                                                                                          | `app/lib/realtime/user-topic.ts` (progress sync, the bell)              |

A school or console message carries only `{ table, op }`; the page re-runs
its loaders, so row level security decides what it sees. A `notification`
message carries the notification's id, kind and school, and the bell reads
again. No client may broadcast. Liveries,
sponsorships, profiles and branches send nothing.

## 12. The payment jobs

Supabase runs them, not the site (owner, 2026-12-09): pg_cron
(`private.setup_jobs`) calls `private.kick_payment_jobs`
(`supabase/schemas/billing/functions/payment_jobs.sql`), which wakes the
Edge Function `payments` (`supabase/functions/payments/`, route `/jobs`,
the Vault's `payment_jobs_secret` as its bearer) only when there is work.
A pass that ends needs no job (owner, 2026-11-30: its track turns
read-only by itself). Each is safe to run twice:

1. **Reconcile** (every quarter hour, when one is due):
   `claim_payment_checks` hands the function the pending payments due a
   check (30 minutes after the checkout, 2 hours later, then daily for a
   week, `payments.next_check_at`), each asked about with the same
   `confirmPayment` as the webhook (`supabase/functions/_shared/payments/confirm.ts`).
2. **Payouts** (02:40 UTC): Paystack's settlements for DriveRush and each
   school's subaccount (`payout_accounts`), each recorded with
   `ledger_record_settlement`; one already paid out (`recorded_settlements`)
   is not asked about again.
3. **Revenue** (02:50 UTC, plain SQL): `ledger_recognise` for today.

The notifications have their own jobs in the database (pg_cron: the email
kick every minute, the daily notifications, the prune), described in
[notifications](../notifications.md#the-jobs).

## 13. Environment

One checked set (`app/lib/env/schema.ts`), every value required in every
environment and described in `.env.example`. `npm run dev`, `npm run build`
(`vite.config.ts`) and the server's start (`app/entry.server.tsx`) refuse
to run without it; `npm run env:check` checks `.env` alone. Server code
reads `getServerEnv()` (`app/lib/env/env.server.ts`); the browser reads its
public part from the page's `window.ENV` (`clientEnv()`,
`app/lib/env/client.ts`). There are no switches and no `VITE_` settings.

| Variable                                                     | Used by                                                                       | Browser |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------- |
| `APP_ENV`                                                    | what the rest must look like; analytics' `app_env`; noindex off production    | yes     |
| `APP_ORIGIN`                                                 | links in emails, Paystack's return (`app/lib/server/app-origin.server.ts`)    |         |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`                   | `app/database/env.server.ts`, `app/database/env.client.ts`                    | yes     |
| `SUPABASE_SECRET_KEY`                                        | `app/database/supabase/service.server.ts`                                     |         |
| `SESSION_SECRET`, `HONEYPOT_SECRET`                          | `app/lib/forms/toast.server.ts`, `app/lib/auth/auth-flow.server.ts`, honeypot |         |
| `EMAIL_TOKEN_SECRET`                                         | `app/lib/notifications/stop-token.server.ts`                                  |         |
| `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST`, `GA_MEASUREMENT_ID` | `app/lib/posthog.ts`, `app/lib/ga.ts` (never sent from `test`)                | yes     |
| `META_PIXEL_ID`, `TIKTOK_PIXEL_ID`                           | `app/lib/ad-pixels.ts` (only after the visitor taps Allow; never from `test`) | yes     |

Not read by the app: `SEED_SU_EMAIL`, `SEED_SU_PASSWORD` (`seed/seed.ts`),
`LIVERY_SUPABASE_URL`, `LIVERY_SUPABASE_PUBLISHABLE_KEY`, `LIVERY_STAFF_EMAIL`
(`seed/livery-publish.ts`), and the tools' and tests' own (`.env.example`).
In production every setting is a Netlify environment variable, filled by
`npm run setup:production`
([deploying](../deploying.md)).

The Edge Function `notification-emails` has its own settings, checked with
zod at start (`supabase/functions/_shared/deno/env.ts`):
`NOTIFICATION_EMAILS_SECRET`, `EMAIL_TOKEN_SECRET`, `SITE_URL`,
`RESEND_API_KEY`, `EMAIL_FROM`, `MAILPIT_URL`. Locally they come from
`supabase/functions/.env`; live, from `npm run setup:production`
([deploying](../deploying.md)). It reads Supabase's own injected
`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, not the app's settings.

Google's local keys (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and
`_SECRET`, the one "DriveRush" OAuth client, the same as production's) are read by `supabase/config.toml` from the supabase folder's own
env file, not `.env.local`. Going live with these: [operations.md](operations.md).

## 14. npm scripts

From `package.json`.

| Script                           | What it does                                                                                                                                             |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `db:start`, `db:stop`            | The local stack (ports 54720 to 54729)                                                                                                                   |
| `db:baseline`                    | Refuses: the baseline migration is live and never rebuilt (`scripts/db-baseline.mjs`)                                                                    |
| `db:reset`                       | Migrations, plans and the test personas (`supabase/seeds/local_demo.sql`)                                                                                |
| `db:gen-types`, `db:types:check` | Writes `app/database/types/database.ts`; checks it is current                                                                                            |
| `db:sync`                        | Snaplet reads the schema for the seed                                                                                                                    |
| `db:seed`, `db:refresh`          | The full demo (`seed/README.md`); `db:refresh` is `db:sync` then `db:seed`                                                                               |
| `db:diff:check`                  | Fails unless the schemas and the database agree                                                                                                          |
| `db:diff -- <name>`              | A new migration from the schema files: every schema change                                                                                               |
| `db:advisors`, `db:lint`         | Supabase's advisors at WARN; function bodies type-checked                                                                                                |
| `test:pgtap`                     | The pgTAP suites                                                                                                                                         |
| `test:db`                        | `test:pgtap`, then the `db` and `routes` Vitest projects                                                                                                 |
| `test:routes`, `test:security`   | The route suite alone; the pen test                                                                                                                      |
| `test:e2e`                       | Playwright, reusing the dev server                                                                                                                       |
| `e2e:smoke`, `e2e:all`           | The journeys tagged `@smoke` (in the pre-push hook); every journey on a fresh full demo                                                                  |
| `prepush`                        | The pre-push hook's checks (`scripts/prepush.ts`): migrations append-only, `check`, `db:diff:check`, `test:db`, `e2e:smoke`                              |
| `setup:production`               | Netlify's settings and the live Supabase side (`scripts/production/setup.ts`): [deploying](../deploying.md)                                              |
| `make-su -- <email>`             | Makes the first su on the live project (`scripts/production/make-su.ts`)                                                                                 |
| `livery:publish <slug>`          | Uploads a livery folder as a draft (`--live` publishes locally, `--hosted` targets the hosted project): [livery-generation.md](livery-generation.md)     |
| `promo:publish <slug>`           | Uploads a promotion folder (`seed/fixtures/promos/<slug>/`), the same flags                                                                              |
| `build:sponsors <slug>`          | Draws a school's livery art into `seed/fixtures/liveries/`                                                                                               |
| `build:car-thumbs`               | The car menu pictures for a livery                                                                                                                       |
| `notifications:build`            | Writes the notification kinds from the code to `supabase/catalog/notification-kinds.json` and, when they changed, a `*_notification_kinds.sql` migration |
| `fn:check`, `fn:lint`, `fn:test` | Type-checks, lints and tests the Edge Functions with Deno (in `npm run check`)                                                                           |
| `docs:check`                     | This doc's paths, links and dashes (`scripts/docs-check.ts`)                                                                                             |

## 15. Tests

| Suite                           | Where                                                                                                                                                                                                                                                                                                                                                                                     | What                                                                                                                                                                                                                                         |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Security manifest               | `supabase/tests/database/000_security_manifest.test.sql`                                                                                                                                                                                                                                                                                                                                  | Declared access for every function, table and policy; the test personas and `tests.make_world`                                                                                                                                               |
| Security checks                 | `supabase/tests/database/security_function_access.test.sql`, `security_function_guards.test.sql`, `security_table_access.test.sql`, `security_rls_matrix.test.sql`, `security_advisors.test.sql`, `security_default_privileges.test.sql`                                                                                                                                                  | Live grants, guards and policies against the manifest                                                                                                                                                                                        |
| School behaviour (pgTAP)        | `supabase/tests/database/school_setup.test.sql`, `school_admins.test.sql`, `school_scope.test.sql`, `student_links.test.sql`, `invite_limits.test.sql`, `school_bank.test.sql`, `school_media.test.sql`, `realtime_topics.test.sql`, `lifecycle.test.sql`, `performance.test.sql`                                                                                                         | Set-up and hand-over, the team and its invites (accept, decline), who reaches which branch (`school_scope`), paying to join, private declines, invite limits, banks, media, topics, current and past students, the indexes under 5,000 links |
| Audit and notifications (pgTAP) | `supabase/tests/database/audit.test.sql`, `notifications.test.sql`, `notification_jobs.test.sql`                                                                                                                                                                                                                                                                                          | One row per change, who reads what; routing, preferences, scopes, dedupe; the queue, the jobs and the prune                                                                                                                                  |
| Edge Functions (Deno)           | `supabase/functions/notification-emails/handler.test.ts`                                                                                                                                                                                                                                                                                                                                  | The email sender's handler with fakes (`npm run fn:test`)                                                                                                                                                                                    |
| Money (pgTAP)                   | `supabase/tests/database/passes.test.sql`, `school_deals.test.sql`, `entitlements.test.sql`, `tracks.test.sql`, `ledger.test.sql`                                                                                                                                                                                                                                                         | Checkout, settle, tracks and parallel passes at their edges, prices, tiers, the books                                                                                                                                                        |
| Database through the API        | `test/db/auth-and-schools.test.ts`, `test/db/data-layer.test.ts`, `test/db/school-media.test.ts`, `test/db/current-students.test.ts`, `test/db/deal-cut.test.ts`                                                                                                                                                                                                                          | Real Auth and Data API as each person; `app/database` functions; Storage; `linkIsCurrent` against the database                                                                                                                               |
| Routes                          | `test/routes/school-dashboard.test.ts`, `test/routes/school-journey.test.ts`, `test/routes/school-invites.test.ts`, `test/routes/school-profile.test.ts`, `test/routes/school-home.test.ts`, `test/routes/school-activity.test.ts`, `test/routes/notifications.test.ts`, `test/routes/notification-stop.test.ts`, `test/routes/console-and-invites.test.ts`, `test/routes/passes.test.ts` | Loaders and actions with persona cookies, Paystack stubbed                                                                                                                                                                                   |
| Pen test                        | `test/security/school-actions.test.ts`, `test/security/money-and-data.test.ts`, `test/security/edges.test.ts`                                                                                                                                                                                                                                                                             | Hand-written attacks on the actions, money, files and request edges                                                                                                                                                                          |
| End to end (personas)           | `e2e/specs/personas/staff-sets-up-a-school.spec.ts`, `owner-gets-ready.spec.ts`, `branch-admin-runs-students.spec.ts`, `admin-of-two-schools.spec.ts`, `notifications.spec.ts`, `learner-joins-and-pays.spec.ts`, `pass-ends.spec.ts`, `books-close-a-month.spec.ts`, `guest-and-gates.spec.ts`, `attacks-in-the-browser.spec.ts`                                                         | Each person's journey in the browser                                                                                                                                                                                                         |
| End to end (older)              | `e2e/specs/school.spec.ts`, `e2e/specs/console.spec.ts`                                                                                                                                                                                                                                                                                                                                   | The dashboard and console pages                                                                                                                                                                                                              |
| Clean-up                        | `test/support/leftovers.ts`                                                                                                                                                                                                                                                                                                                                                               | Removes the schools and accounts the suites made, so the seeded demo stays as seeded                                                                                                                                                         |
| Seeds stay local                | `test/seed/local-only.test.ts`                                                                                                                                                                                                                                                                                                                                                            | The SQL and TypeScript seeds refuse a hosted database                                                                                                                                                                                        |

The personas (who is who, every password) are in `seed/README.md`.
