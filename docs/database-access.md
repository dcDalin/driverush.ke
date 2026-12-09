# Database access

Who can do what in the DriveRush database. The source of truth is the
manifest in `supabase/tests/database/000_security_manifest.test.sql`, which
pgTAP checks against the live grants and policies; this page explains it.

## The people

| Who                      | How they get it                                                                       | Notes                                                                                                                                                                                                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest                    | not signed in                                                                         | Reads active plans only. Progress is not saved.                                                                                                                                                                                                               |
| Learner                  | any account (`user`)                                                                  | Own profile, own tracks and progress, own school links and declines, `my_entitlement()`, `my_tracks()`.                                                                                                                                                       |
| School owner (school su) | invited by DriveRush staff (`admin_create_school`, `admin_hand_over_school`); accepts | One per school. Runs branches and admins; sees every branch's students and progress.                                                                                                                                                                          |
| School admin             | invited by the owner (`school_add_admin`); accepts                                    | At most 50 per school (pending invites count). Adds, moves and releases students and reads progress in every branch (owner, 2026-11-30); their assigned branch is only the default in forms. Reads the team and branches. Can be an admin of several schools. |
| DriveRush admin          | `driverush_admin` in `user_roles`                                                     | Creates, suspends and re-owns schools; reads everything. Password session only.                                                                                                                                                                               |
| DriveRush su             | `driverush_su` in `user_roles`                                                        | Everything an admin can, plus granting and revoking platform roles. Password session only.                                                                                                                                                                    |

## A learner's tier and pass (`my_entitlement()`)

Two separate things (owner, 2026-11-25): the tier says whose cars a learner
sees, and `full_access` says whether a pass is running. Both answer for the
track the learner chose (owner, 2026-11-30; see below).

| Tier     | When                                                                | Cars                                 |
| -------- | ------------------------------------------------------------------- | ------------------------------------ |
| `school` | the chosen track is a school's, its pass runs, the school is active | that school's livery (`school_slug`) |
| `paid`   | the chosen track is their own and its pass runs                     | sponsor schools take turns           |
| `free`   | signed in, the chosen track's pass is not running                   | sponsor schools take turns           |
| guest    | not signed in                                                       | sponsor schools take turns           |

An invite opens nothing. A pass (`learner_subscriptions`, a calendar month,
or three on the three-month pass; owner, 2026-12-06) opens the course past
the free levels: bought alone (the month pass KES 1,200 list, at the su's
offer price while one runs) or through a school at the school's own price (no ceiling; at least
KES 100, the same for every school, `private.school_min_price(school)`).
DriveRush's cut is the school's deal, a percentage of the school's price
(`school_deals`, 10% to 50%, usually 25%, rounded down to the shilling at
checkout by `private.deal_cut_kes`; `billing/functions/school_deals.sql`,
read in the app through `app/database/billing/deals.ts`), kept whole: the
school's share pays Paystack's fee. Paying a school's pass is how a learner joins it.
The functions are `billing/functions/passes.sql` (checkout, settle, fail,
refund), `pricing.sql` (the su's list prices, offers, school pass terms and
free time, and `pass_prices()` for anyone) and `school_passes.sql` (code, price, earnings, the bank: the owner
asks with `school_request_bank` through the server, staff approve with
`admin_review_bank`; staff money views). The whole flow and its set-up:
`docs/schools/payments.md`.

## Tracks (`learner_tracks`)

Several passes at once, one progress each (owner, 2026-11-30;
`billing/functions/learner_tracks.sql`):

- Every account has one own track, made at sign-up. Each school the learner
  pays adds a track, made at the first payment as a copy of the board they
  were on (`private.copy_track_progress`).
- Every pass has a `track_id`. Passes on different tracks run in parallel;
  on one track there is one at a time (owner, 2026-12-06):
  `start_pass_checkout` refuses `pass_running` while time runs there, and
  free time (referral, the su's grants) is added after what runs. A second
  payment that settles anyway starts when the first ends
  (`settled_while_running` in `platform_audit_events`).
- The latest `chosen_at` is the track the app loads (`choose_track`); a new
  pass's track is chosen at once. `my_entitlement()` also returns
  `chosen_track_id`, `own_track_id`, `writable`, `other_running` and
  `pass_starts_at`.
- `learner_progress` is keyed by (`track_id`, `store`). Only the `board`
  store is kept per track (`private.track_stores()`); every other store is
  on the own track. A write passes `private.can_write_progress`: any store
  on the own track; on a school track only the board, and only while its
  pass runs. A track whose pass ended is read-only.

## School links (`school_student_links`)

Invites lapse and are sent within limits (owner, 2026-11-26;
`students/functions/invite_resend.sql`). A waiting student link and an owner
or admin invite lapse 7 days after they were last sent: they stay
`pending`, but nothing offers them to the learner, lets them be paid or
joined, or counts them in the 50 admins. Sending one again
(`school_resend_student_invite`, `school_resend_member_invite`, or adding
the same email again) renews it for 7 days, at most 5 times and at least 10
minutes apart (`resend_too_soon`, `resend_limit`). Adding a student who has
already joined is refused (`already_linked`).

- A school invites an email to a branch (`school_add_student`): always
  `pending`, with no account on it, so the school never learns whether the
  email has one.
- The learner joins by paying the school's pass (owner, 2026-11-30):
  `settle_payment` turns the invite `active` (enrolled). Nothing starts at
  sign-up. A learner may be enrolled with several schools.
- "No thanks" (`learner_decline_school_link`) is a row in
  `school_invite_declines`, which the school cannot read: to it the invite
  stays `pending` until it lapses.
- `learner_accept_school_link` only rejoins a school whose pass still runs
  on the learner's track for it; otherwise `payment_required`.
- A school can release a student (`released`; the learner keeps the pass),
  withdraw a pending invite, or move a student between its branches.
- Each link says how the learner came (`source`: `invite`, `bulk`, or
  `school_code` when they paid with the code on their own) and who invited
  them (`added_by`). `pass_ends_at` copies the end of their pass with the
  school, so the dashboard reads current students only
  (`private.link_is_current`).
  The learner can leave (`left`). A pass that ends leaves the link `active`.
- The school sees, through `school_student_progress`, `school_roster`,
  `school_student_detail` and `school_class_overview`, only its own track of
  an enrolled learner (and signs, practice time and the test from their own
  track), and only its own pass, running or ended. Never another school's,
  or which track is chosen.

## Team invites (`school_member_invites`)

No one joins a school's team without saying yes (owner, 2026-11-30;
`schools/functions/member_invites.sql`):

- `school_add_admin` and a hand-over (`admin_hand_over_school`) always make
  a `pending` invite, account or not, so the school is never told whether
  the email has an account. Signing up joins nothing.
- The person reads their invites with `my_member_invites()` and answers
  with `school_accept_member_invite` or `school_decline_member_invite`. Both
  match the invite's email against the caller's confirmed address in
  `auth.users`, never a value from the client. A declined invite is
  `declined`, and the school sees it.
- `my_schools()` lists the schools the caller runs, for `/school`, the
  switcher and the account menu.

## Who did what, and who is told

Every change in a school writes one row in `school_audit_events`
(`private.audit`, append-only), and that row makes the notifications
(`private.route_audit_event`, `private.notify`). Each person reads only
their own notifications. The guides: [audit.md](audit.md),
[notifications.md](notifications.md).

DriveRush's own changes that belong to no school (a price, an offer, the
school pass's terms, free time, a payment settled while a pass ran) write
one row in `platform_audit_events` (`private.platform_audit`, append-only,
owner 2026-12-06), which only the su reads.

## Functions a client can call

| Function                                                                                                                                                                                   | Who                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| `my_entitlement()`, `my_tracks()`, `choose_track`                                                                                                                                          | the learner                                                                               |
| `learner_accept_school_link`, `learner_decline_school_link`, `learner_leave_school`                                                                                                        | the learner the link is for                                                               |
| `school_add_student`, `school_release_student`, `school_cancel_student_invite`, `school_move_student_branch`                                                                               | owner, any admin of the school (never staff)                                              |
| `school_student_progress`, `school_roster`, `school_student_detail`, `school_class_overview`, `school_student_history`                                                                     | owner, any admin of the school, staff                                                     |
| `school_activity`                                                                                                                                                                          | owner and staff (everything), an admin (their own actions)                                |
| `my_schools()`, `my_member_invites()`, `school_accept_member_invite`, `school_decline_member_invite`                                                                                       | the caller (invites for their confirmed email)                                            |
| `my_notifications`, `my_unread_counts`, `mark_notifications_read`, `my_notification_settings`, `set_notification_preference`, `set_notification_scope`                                     | the caller, their own rows                                                                |
| `school_members_list`                                                                                                                                                                      | owner, admins, staff                                                                      |
| `school_create_branch`, `school_update_branch`, `school_add_admin`, `school_set_admin_branches`, `school_remove_admin`, `school_cancel_member_invite`                                      | owner, staff                                                                              |
| `admin_create_school`, `admin_set_school_status`                                                                                                                                           | DriveRush su or admin                                                                     |
| `school_update_profile`, `school_update_branch_details`                                                                                                                                    | owner, staff                                                                              |
| `admin_publish_livery`, `admin_retire_livery`, `admin_livery_draft_get`, `admin_set_sponsorship`, `admin_end_sponsorship`                                                                  | DriveRush su or admin                                                                     |
| `admin_list_schools` (one page, searched and filtered), `admin_hand_over_school` (invites the owner by email, optionally keeping the old owner as an admin; a school in `setup` goes live) | DriveRush su or admin                                                                     |
| `school_pass_info`, `school_earnings`                                                                                                                                                      | owner, admins (every branch), staff                                                       |
| `school_set_pass_price`                                                                                                                                                                    | owner only                                                                                |
| `school_request_bank`                                                                                                                                                                      | the server only (after its owner check)                                                   |
| `admin_set_school_payments`, `admin_review_bank`, `admin_list_bank_requests`, `admin_list_payments`, `admin_payment_totals`                                                                | DriveRush su or admin                                                                     |
| `board_schools()`                                                                                                                                                                          | anyone, guests included                                                                   |
| `grant_platform_role`, `revoke_platform_role`                                                                                                                                              | DriveRush su                                                                              |
| `admin_set_plan_price`, `admin_create_price_offer`, `admin_stop_price_offer`, `admin_set_school_pass_terms`, `admin_grant_time`                                                            | DriveRush su                                                                              |
| `pass_prices()`                                                                                                                                                                            | anyone, guests included                                                                   |
| `record_acquisition`                                                                                                                                                                       | the learner, once (their own row at `/welcome`)                                           |
| `claim_notification_emails`, `ack_notification_email`, `stop_notification_email`, `set_job_secret`, `setup_jobs`                                                                           | the service role only (the Edge Function, the stop page's server, `scripts/jobs-push.ts`) |

## Tables a client can read

| Table                                                              | Rows a client sees                                                         | Client writes                                                        |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `profiles`                                                         | own; staff all                                                             | own `full_name`, `avatar_url`                                        |
| `user_roles`                                                       | own; su all                                                                | none                                                                 |
| `schools`, `school_branches`                                       | staff; the school's members; learners it has added                         | none                                                                 |
| `school_members`, `school_member_branches`                         | staff; the school's members                                                | none                                                                 |
| `school_member_invites`                                            | staff; the school owner                                                    | none                                                                 |
| `school_student_links`                                             | own; the school's owner and every admin (`private.my_school_ids()`); staff | none                                                                 |
| `school_audit_events`                                              | the school's owner (all of it); anyone their own actions; staff            | none, ever (append-only; `private.audit`)                            |
| `notification_kinds`                                               | anyone signed in                                                           | none                                                                 |
| `notifications`, `notification_preferences`, `notification_scopes` | own                                                                        | none (the functions above)                                           |
| `learner_progress`                                                 | own                                                                        | own rows, where `private.can_write_progress` allows                  |
| `learner_tracks`                                                   | own; staff                                                                 | none                                                                 |
| `school_invite_declines`                                           | own; staff (never the school)                                              | none (`learner_decline_school_link`)                                 |
| `plans`                                                            | anyone (active); staff all                                                 | none                                                                 |
| `learner_subscriptions`                                            | own; staff                                                                 | none                                                                 |
| `school_subscriptions`                                             | the school owner; staff                                                    | none                                                                 |
| `payments`                                                         | the payer; the school owner; staff                                         | none                                                                 |
| `school_payment_settings`                                          | the school owner; staff                                                    | none                                                                 |
| `school_profiles`                                                  | anyone: active schools; members and staff: their own always                | none (`school_update_profile`)                                       |
| `school_liveries`                                                  | anyone: live liveries of active schools; staff: all                        | staff only: insert drafts, edit content, delete all but the live one |
| `school_sponsorships`                                              | staff                                                                      | none (`admin_*` functions)                                           |
| `price_offers`                                                     | staff (anyone reads today's price through `pass_prices()`)                 | none (the su's `admin_*` functions)                                  |
| `platform_audit_events`                                            | su                                                                         | none, ever (append-only; `private.platform_audit`)                   |
| `learner_acquisition`                                              | staff                                                                      | none (`record_acquisition`)                                          |
| storage `school-media`                                             | anyone by public URL; listing: staff                                       | staff only (and the server)                                          |
| `advertisers`, `promos`, `promo_placements`                        | staff; anyone the promotions shown now through `active_promos()`           | staff only (the 5-livery cap and the rest are triggers)              |
| `promo_audit_events`                                               | staff                                                                      | none (triggers)                                                      |
| storage `promo-media`                                              | anyone by public URL; listing: staff                                       | staff only                                                           |

Who made or edited a profile or livery (`updated_by`, `created_by`) is
granted to nobody. Going live or retiring a livery is
`admin_publish_livery` / `admin_retire_livery`, which keep one live livery
per school; staff cannot set `status` directly.

Errors: `42501` refused (wrong caller), `P0001` a business rule (`admin_limit`,
`already_owner`, `invalid_branches`, `not_pending`, `not_active`, `not_open`,
`school_inactive`, `branch_inactive`, ...), `P0002` not found.

## Lists that grow (owner, 2026-12-06)

A list a learner, a school or staff can make long never reads the whole
table to show one page:

- **The API answers 1,000 rows at most** (`max_rows` in
  `supabase/config.toml`); asking for more is cut short without a word. A
  read that can pass that pages in a stable order with `readAllPages`
  (`app/database/pages.ts`): the school dashboard's current students, an
  account's ledger lines, a month's statement.
- **Pick the page first, then join.** A paged function finds the page's ids
  from its own table and index (newest first), then joins names and figures
  for those rows only: `admin_list_payments`, `school_activity`,
  `admin_list_learners`.
- **Counts stop at 10,000**: `count(*) from (... limit 10001)`, read with
  `capCount` and shown with `countLabel` (`app/lib/list-count.ts`: "Over
  10,000 learners").
- **Search** with `ilike '%term%'` is backed by trigram indexes (`pg_trgm`,
  `profiles_email_trgm_idx`, `profiles_full_name_trgm_idx`).
- **Leaderboards** never rank everyone: `private.leaderboard_scores` (a
  view, one branch per board and period, the listed rules built in) is
  filtered to one board, the top read in points order with a limit, and a
  rank is one more than the count above (`private.leaderboard_standing`).
- **Cursors** on lists where rows share a time carry the id too
  (`my_notifications`' `p_before_id`, `?before=<time>~<id>`).

## Where people use it

| Page                           | Who                                                 | What                                                                                                                                |
| ------------------------------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Account menu (top bar)         | any signed-in learner                               | their passes and which one to play; their schools; schools waiting for them (Join opens the school's checkout, No thanks); sign out |
| `/school`, `/school/:schoolId` | school owner, school admins, staff                  | invitations to accept; students by branch with progress; activity; team and branches (owner and staff change them, admins read)     |
| `/account/notifications`       | anyone signed in                                    | their notifications and their switches ([notifications.md](notifications.md))                                                       |
| `/console`                     | DriveRush su and admin (password or Google session) | schools, owners, status; staff roles (su)                                                                                           |

Progress rows (`learner_progress.data`) hold `{ "json": <the store's saved
value> }`, the localStorage value of that store, one row per track and store.
The app syncs them (`app/lib/progress/`: the board on the chosen track, the
rest on the own track). The phone also sends each attempt as an event
(`record_learner_events`), and the database builds progress tables from
both; dashboards read those tables, never the saved rows
(`app/database/schools/progress.ts`).

## Trying it locally

`npm run db:reset` gives the test personas, and `npm run db:seed` the full
demo: 6 schools, their owners and admins, and learners in every state
(invited, paid one school, paid two schools with the second in use, said no
to one, released, moved, pass ended and view only, renewed, own pass then
invited, free). Every account's password is
`driverush-local-1`. The table of who is who, and how to add your own su
(`SEED_SU_EMAIL` in `.env.local`), is in `seed/README.md`.
