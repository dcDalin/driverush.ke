# Notifications

**Audience: developers, staff and school owners.** Everyone who runs a
school, every learner and DriveRush staff hear what concerns them: on a bell
in the app, live, and by email for what matters most (owner, 2026-11-30).
Each person chooses, kind by kind and school by school, so it never gets too
busy. Notifications are made only in the database, from the school's
[audit trail](audit.md) and from daily jobs; no client can write one.

```
a change ─▶ private.audit ─▶ school_audit_events
                               └─ trigger route_audit_event ─┐
pg_cron notify-daily ─▶ private.notify_daily ────────────────┤
                                                             ▼
                                   private.notify (switches, dedupe, the row)
                                     ├─ realtime.send on user:<id> ─▶ the bell
                                     └─ pgmq notification_emails
                                          ▲ every minute: kick_notification_emails
                                          └─ Edge Function notification-emails
                                               ─▶ Resend (or Mailpit) ─▶ ack
```

## Kinds

A kind is one sort of notification: who it is for, whether it is on by
default in the app and by email, and its words. Kinds are data from the
code. The source is `KINDS` in
`supabase/functions/_shared/notification-kinds.ts`, shared by the app
(`app/lib/notifications/kinds.ts` re-exports it) and the Edge Function, so
the bell and the email say the same words.

| Audience  | Kinds                                                                                                                                                                                           | Who in the school                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `school`  | `student_invited`, `learner_joined`, `learner_self_joined`, `pass_renewed`, `student_moved`, `student_released`, `learner_left`, `pass_ending_soon_school`, `student_ready`, `student_inactive` | owner and admins                       |
| `school`  | `admin_joined`, `admin_declined`, `admin_left`, `bank_approved`, `bank_refused`, `deal_changed`, `deal_ending`                                                                                  | the owner                              |
| `school`  | `price_changed`, `branch_changed`                                                                                                                                                               | the admins (the owner made the change) |
| `learner` | `school_invited_you`, `pass_started`, `pass_ending_soon`, `released_by_school`, `moved_branch`, `enrolled_by_school`, `referral_rewarded` ([invites](invites.md))                               |                                        |
| `learner` | follow-ups: `first_drive`, `free_road_done`, `invite_friends`, `come_back`, `test_countdown` ([below](#follow-up-emails))                                                                       | email only                             |
| `school`  | follow-ups: `school_setup_left`, `school_week` ([below](#follow-up-emails))                                                                                                                     | the owner, email only                  |
| `account` | `team_invite` (a school invites you onto its team)                                                                                                                                              |                                        |
| `staff`   | `bank_to_check`, `school_handed_over`, `deal_ending_staff`                                                                                                                                      | DriveRush su and admins                |

Every kind is on in the app by default. Email is on by default only for
`learner_joined`, `learner_self_joined`, `admin_joined`, `admin_declined`,
`admin_left`, `pass_started` (the learner's receipt for a school pass, with
the self-enrolment fee when they paid one), `enrolled_by_school`,
`pass_ending_soon`, `referral_rewarded`, `bank_to_check`,
`deal_ending` and `deal_ending_staff`. A new deal (`deal_changed`) has its email off: the owner
gets the DealNotice with the agreement attached instead
(`deal_notice`, queued by the database: [DriveRush's own emails](#driverushs-own-emails)). On the bell it
names the new percentage from its `percent` param ("DriveRush keeps 25% of
each pass"). The bank decision
(`bank_approved`, `bank_refused`) has its email off because the owner
already gets a fuller direct email (`bank_decision`, queued by
`admin_review_bank`). The values live in `KINDS`; the list
above is a guide.

**Keeping the database in step.** `npm run notifications:build`
(`scripts/notifications-build.ts`) writes `KINDS` as
`supabase/catalog/notification-kinds.json` and, when they changed, as
a migration `supabase/migrations/<version>_notification_kinds.sql` (owner,
2026-12-09: no build writes to the database). Both are committed;
`app/lib/notifications/kinds.test.ts` fails when they differ from the code.
`private.notification_kinds_sync` upserts the kinds into
`public.notification_kinds` and retires (`retired_at`) any kind no longer in
the list. A kind is never deleted, so old notifications and preferences
still point at it; a retired kind is never sent. The sync runs:

- live, when Supabase's GitHub integration applies the migration on the
  push to `main`;
- locally, on every `npm run db:reset` (the migrations) and after the demo
  seed's wipe (`seed/src/steps/reset.ts` runs the kinds' and the catalog's
  migrations again).

## Who hears what (routing)

`private.route_audit_event`
(`supabase/schemas/notifications/functions/notify.sql`) is an `AFTER INSERT`
trigger on `school_audit_events`, so it runs in the same transaction as the
change. Each action becomes zero or more notifications:

| Audit action                                   | Kind(s)                                                                                        | To                                                                      |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `student_invited`                              | `student_invited` (a class is one, counted); `school_invited_you`                              | the school's people by scope; the learner, if an account has that email |
| `learner_joined`, `pass_renewed`               | `learner_joined`, `learner_self_joined` (paid with the code) or `pass_renewed`; `pass_started` | the school's people by scope; the learner                               |
| `student_moved`                                | `student_moved`; `moved_branch`                                                                | the school's people by scope; the learner                               |
| `student_released`                             | `student_released`; `released_by_school`                                                       | the school's people by scope; the learner                               |
| `student_enrolled`                             | `enrolled_by_school`                                                                           | the learner                                                             |
| `learner_left`                                 | `learner_left`                                                                                 | the school's people by scope                                            |
| `admin_invited`                                | `team_invite`                                                                                  | the person invited, if they have an account                             |
| `admin_joined`, `admin_declined`, `admin_left` | the same names                                                                                 | the owner                                                               |
| `bank_sent`                                    | `bank_to_check`                                                                                | every staff member                                                      |
| `bank_reviewed`                                | `bank_approved` or `bank_refused`                                                              | the owner                                                               |
| `deal_set`                                     | `deal_changed`                                                                                 | the owner                                                               |
| `price_changed`                                | `price_changed`                                                                                | the admins                                                              |
| `branch_created`, `branch_updated`             | `branch_changed`                                                                               | the admins                                                              |
| `owner_changed`                                | `school_handed_over`                                                                           | every staff member                                                      |

Every other action is recorded but tells no one. Four rules hold for all:

- **The actor is never told** of their own doing (`private.notify` drops a
  recipient who is the actor).
- **A learner never learns who in the school did it** (owner, 2026-12-01).
  Their notifications, and a team invite to someone not yet on the team,
  carry no `actor` in `params` and no `actor_id`: a person's name may be
  their email. The school's own people still see who did what.
- **Scope.** The school's people are found by `private.notify_school_people`,
  from each person's scope for that school (`notification_scopes`): `all`
  (everything in the school), `mine` (events in their default branches,
  events with no branch, and the students they added) or `none`. Owners
  start on `all`, admins on `mine`, so a school with 50 admins does not tell
  each of them everything.
- **The admin who enrolled a student always hears** about that student
  (`added_by`), whatever branch it happens in, unless they chose `none`.

`private.notify_daily` (below) adds what time brings: `pass_ending_soon` to
the learner 7 days and 1 day before a pass ends (unless another pass carries
on after it), `pass_ending_soon_school` to the school 7 days before,
`student_inactive` on the day a student with a running pass has been quiet
a week, `student_ready` the day after a student becomes ready for the test,
and `deal_ending` (the owner) and `deal_ending_staff` (every staff member),
once, within 30 days of the end of a school's latest deal.

## Preferences and scopes

Two switches per kind, **In the app** and **Email**, in
`notification_preferences`. A person may set them everywhere
(`school_id` null) or for one school they run. For each notification,
`private.notification_switches` takes the first that exists:

1. the person's row for this kind and this school;
2. their row for this kind everywhere;
3. the kind's default.

When both are off, nothing is made. When only email is on, the row is made
already archived, so it never shows on the bell.

Everything is set on `/account/notifications/settings`
(`app/routes/account-notification-settings.tsx`): first, one switch for
every email ("Emails from DriveRush", [below](#unsubscribe-from-all-emails));
then, for each school the person
runs, how much of it they hear (the scope), then each kind's two switches;
then their own kinds (as a learner, team invites); then, for staff, the
console's. Each switch saves at once (`set_notification_preference`,
`set_notification_scope`). `my_notification_settings()` lists only the
kinds a person can get: school kinds if they run a school, staff kinds if
they are staff.

## The bell and live delivery

`private.notify` writes one row in `public.notifications` per person told:

- `kind`, `school_id` (null for a learner's own), `params` (names and
  numbers only, at most 2 KB, rendered as plain text), `path` (where it
  opens: a path on the site, never another site), `actor_id`,
  `audit_event_id`, `student_link_id`;
- `dedupe_key`, unique per recipient: the same thing twice is one
  notification. A daily job run twice makes nothing new. A class added at
  once (`bulk:` keys) is one notification whose `count` goes up;
- `read_at`, `archived_at`, and `email_state` (`none`, `queued`, `sent`,
  `failed`).

Each person reads only their own rows, and no client writes any. Then, if
the in-app switch is on, `private.notify` calls `realtime.send` on the
person's private topic `user:<id>`, event `notification`, with only the
notification's id, kind and school. Only that person may listen
(`supabase/schemas/realtime/school_broadcasts.sql`). A failed live message
or a missing queue never stops the change that caused it.

In the browser, one channel per page serves both progress sync and the bell
(`app/lib/realtime/user-topic.ts`). `useNotifications`
(`app/lib/notifications/use-notifications.ts`) reads
`/api/me/notifications` (`app/routes/api/me.notifications.ts`) again when a
`notification` event comes, when the channel reconnects, when the window
gets focus and when the phone is back online. Marking read shows at once.

| Where                                                             | Shows                                                                                                                                        |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| The bell (`app/components/notifications/notification-bell.tsx`)   | in the site nav (everything), a school dashboard's top bar (that school's), the console's top bar; unread count, the newest, "Mark all read" |
| The school switcher (`app/components/school/school-switcher.tsx`) | each school's unread count (`my_unread_counts`)                                                                                              |
| `/account/notifications` (`app/routes/account-notifications.tsx`) | every notification, newest first, by school or unread, a page at a time                                                                      |

The reads are `my_notifications`, `my_unread_counts` and
`mark_notifications_read`, each only the caller's own rows; the data layer
is `app/database/notifications.ts`.

## The email pipeline

1. **Queued.** When a new notification's email switch is on,
   `private.notify` sets `email_state` to `queued` and sends
   `{ notification_id }` to the pgmq queue `notification_emails`.
2. **Kicked.** The pg_cron job `notification-emails` runs every minute:
   `private.kick_notification_emails`
   (`supabase/schemas/notifications/functions/notification_jobs.sql`) does
   nothing when the queue is empty (no call, no cost). Otherwise it reads
   two Vault secrets, `functions_url` and `notification_emails_secret`, and
   posts to `<functions_url>/notification-emails` with pg_net and
   `Authorization: Bearer <secret>`. With either secret missing it does
   nothing.
3. **Checked.** The Edge Function `supabase/functions/notification-emails/`
   (Deno) checks its settings with zod before anything runs
   (`supabase/functions/_shared/deno/env.ts`), accepts only a POST whose
   bearer matches `NOTIFICATION_EMAILS_SECRET` (compared in constant time),
   and checks the optional body (`{ "batch": 1..100 }`) with zod. Its
   `verify_jwt` is off in `supabase/config.toml`: the secret is the gate,
   not a user's token.
4. **Claimed.** `claim_notification_emails` takes up to 50 messages and
   hides them for two minutes while it works, with the recipient's address,
   name, kind, school and params. A message read more than five times is
   given up: archived, and its notification marked `failed`, so one bad
   address never blocks the queue.
5. **Rendered and sent.** `handler.ts` (pure, so `deno test` runs it with
   fakes: `handler.test.ts`) renders each with the shared React Email
   component `supabase/functions/_shared/emails/notification.tsx`, in the
   same words as the bell, and sends it through
   `supabase/functions/_shared/send-email.ts` (Resend with the function's
   `RESEND_API_KEY` and `EMAIL_FROM`, else Mailpit with `MAILPIT_URL`).
6. **Acknowledged.** `ack_notification_email` marks it `sent` and deletes
   the message, or leaves it (`retry`) to come back after the two minutes.

Locally `npm run db:start` serves the function, with the local values in
`supabase/functions/.env`, and
`supabase/seeds/local_demo.sql` sets up the queue, the jobs and the Vault
secrets, so notification emails land in Mailpit within a minute.

## Web push

Owner, 2026-12-12. A notification goes to a phone that allowed DriveRush's
notifications instead of by email: one channel, never both. Push is a
switch beside In the app and Email (`notification_preferences.push`, else
the kind's `default_push`: on for the learner's kinds, `KindDef.push` to
say otherwise; `week_recap` stays an email). `private.notify` and the
nudges choose push when the switch is on and the person has a phone that
takes pushes (`private.push_ready`: saved, not failing three times running),
setting `push_state` to `queued` instead of `email_state`; the message goes
on the same queue, `notification_emails`. Everything is in
`supabase/schemas/notifications/functions/push.sql`.

| Part             | Where                                                                                                                                                                               |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phones           | `push_subscriptions` (endpoint, keys; no client access), 10 a person, moved to the account that saves it last                                                                       |
| Saved, forgotten | `save_push_subscription`, `remove_push_subscription` (the caller's own), from `/api/me/push`                                                                                        |
| Switches         | `set_notification_push` (keeps In the app and Email as they are)                                                                                                                    |
| Claimed          | `claim_notification_emails` says `channel` and hands over the person's phones, read in the claim                                                                                    |
| Sent             | `notification-emails/handler.ts`: the bell's short words (`notificationWords`), every phone at once, 20 in flight; `send-push.ts` encrypts and signs (`@negrel/webpush`, WebCrypto) |
| Acknowledged     | `ack_notification_push`: phones ok (failures reset), failed (+1) or gone (deleted); the notification `sent`, `retry`, or `no_push`                                                  |
| Shown            | `public/sw.js`: `push` shows it (a newer one of the same kind replaces it), `notificationclick` opens its page in our window, `pushsubscriptionchange` saves a rotated address      |

**No phone took it.** All gone, none left, or no VAPID pair on the
function: `no_push`. The notification's push is `failed` and, when its email
switch is on, it becomes an email at once (the same queue message, visible
again). A push that failed is tried again until the claim gives up on it
(five reads); by then its phones have failed three times and are no longer
used, so the next notification goes by email.

**Cheap.** Pushes are a few hundred bytes each and never go through React
Email; the phones come with the claim (no read per notification); a push
service keeps a message four hours at most (`PUSH_TTL_SECONDS`), so the
19:00 nudge never lands after midnight; the nightly prune drops phones not
seen for 60 days (most learners are done in a month).

**Keys.** The VAPID pair: `VAPID_KEYS` (a JSON JWK pair) and `VAPID_SUBJECT`
(`mailto:`) are the function's secrets; its public half, `VAPID_PUBLIC_KEY`,
is the site's (`clientEnv()`, the key a phone subscribes with). `npm run
setup:production` makes the pair once and keeps it in Netlify; a new pair
would leave every saved phone unable to take pushes until it allows again.
The local pair is in `supabase/functions/.env` and `.env.example`.

The opt-in and where it shows: [streaks.md](streaks.md#notifications-on-the-phone-the-push-opt-in).

## DriveRush's own emails

Owner, 2026-12-09: the site sends no email. Every email DriveRush sends
itself (not a notification, not an Auth code) is queued by the database
function that makes the change, in the same transaction, so a change that
rolls back emails nobody, and one that commits always emails.

| Kind                             | Queued by                                                                                             | To                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------- |
| `student_invite`                 | `school_add_student` (one or a class), `school_resend_student_invite`; never to a learner who said no | the student          |
| `student_released`               | `school_release_student`                                                                              | the student          |
| `invite_withdrawn`               | `school_cancel_student_invite`, `school_cancel_member_invite`                                         | the invited person   |
| `owner_invite`                   | `admin_create_school` with an owner email, `admin_hand_over_school` (with what is done and left)      | the new owner        |
| `admin_invite`                   | `school_add_admin`, `school_resend_member_invite`, the held invites at hand-over                      | the admin            |
| `admin_removed`                  | `school_remove_admin`                                                                                 | the admin            |
| `deal_notice`                    | `admin_create_school`, `admin_hand_over_school`, `admin_set_school_deal` (the agreement PDF attached) | the owner            |
| `bank_decision`                  | `admin_review_bank`                                                                                   | the owner            |
| `bank_change`                    | `school_request_bank` (sent, checked first), `admin_set_school_payments` with a new bank (live now)   | every owner          |
| `welcome_learner`                | `complete_onboarding` (not when a team invite waits for them)                                         | the new learner      |
| `welcome_owner`, `welcome_admin` | `school_accept_member_invite`                                                                         | the new team member  |
| `free_pass_invite`               | `admin_send_free_pass`, `admin_resend_free_pass`                                                      | the person it is for |

Nothing goes while a school is in set-up; its admins hear at hand-over.
Nothing goes to an address that unsubscribed from all emails except
`deal_notice`, `bank_decision` and `bank_change`
([below](#unsubscribe-from-all-emails)): its row is written with the state
`unsubscribed` and never queued.

1. **Queued.** `private.queue_email(kind, to, params, school, key)`
   (`supabase/schemas/notifications/functions/outbound_emails.sql`) writes
   a row in `public.outbound_emails` (no client reads it) and sends its id
   to the pgmq queue `outbound_emails`. `params` are worked out in SQL when
   it is queued (`private.email_student_invite`, `email_member_invite`,
   `email_deal_notice`, `email_bank_change`), so the email says what was
   true at that moment and holds no address: the function puts its own
   `SITE_URL` in the links. A `key` makes it once only (the welcomes).
2. **Woken.** The first email of a transaction also posts to the function
   (`private.post_email_function`, pg_net), which only sends once the change
   commits: the email arrives in seconds. The every-minute job
   (`kick_notification_emails`, which checks both queues) is the fallback.
3. **Sent.** The same Edge Function `notification-emails`, after the
   notifications, claims up to 50 (`claim_outbound_emails`), checks each
   kind's params with zod and renders it
   (`supabase/functions/_shared/emails/outbound.ts`, the words in
   `_shared/emails/messages.ts`; the deal's PDF from
   `_shared/pdf/agreement.ts`), sends it with the idempotency key
   `outbound/<id>`, and acknowledges it (`ack_outbound_email`: `sent`, or
   `retry` after two minutes; given up after five reads as `failed`). A sent
   `deal_notice` sets the deal's `notified_at`.

Tests: `supabase/tests/database/outbound_emails.test.sql` (each change
queues exactly its email), `handler.test.ts` (rendering and sending), and
the route tests read the queued rows rendered with the function's own words
(`test/support/queued-emails.ts`); `test/routes/school-deals.test.ts` waits
for the real email in Mailpit.

## Unsubscribe from all emails

Owner, 2026-12-21: people wrote in asking for no more emails. Every email
DriveRush sends (notifications, nudges, follow-ups and DriveRush's own)
has, under its card, a block with a heading, a line and a real button,
**Unsubscribe from all emails**, never a small grey link
(`supabase/functions/_shared/emails/unsubscribe.tsx`, drawn by the layout
for an email built inside `withUnsubscribe`; the text part ends with the
same words). A notification also offers "stop only these" for its kind
([below](#stop-only-these)). The RFC 8058 headers `List-Unsubscribe` and
`List-Unsubscribe-Post` point at the same link, so a mail app's own
Unsubscribe button stops them all.

- **What stops.** `public.email_unsubscribes` holds the address (not the
  account: a school's invite to someone with no account stops the same
  way). While it is there, `private.notify`, the nudges, the week recap and
  the push fallback make no email, the claims drop any already queued
  (`claim_notification_emails`: `email_state` back to `none`;
  `claim_outbound_emails`: `unsubscribed`), and `private.queue_email`
  writes DriveRush's own as `unsubscribed`. The bell and pushes go on.
  Every helper is in `supabase/schemas/notifications/functions/email_unsubscribes.sql`.
- **What still comes.** Sign-in codes (Supabase Auth's, asked for by the
  person), and a school owner's `deal_notice`, `bank_decision` and
  `bank_change` (`private.essential_email`, mirrored by
  `ESSENTIAL_OUTBOUND` in `supabase/functions/_shared/emails/outbound.ts`):
  their block says "Unsubscribe from all other emails" and they carry no
  List-Unsubscribe header.
- **The link** is `/account/notifications/unsubscribe?t=<token>`
  (`app/routes/account-email-unsubscribe.tsx`). The token
  (`signUnsubscribeToken` in `supabase/functions/_shared/email-token.ts`)
  names a person (a notification) or an `outbound_emails` row (one of
  DriveRush's own), never the address, signed under `EMAIL_TOKEN_SECRET`
  over `all.` and the payload so it never reads as a stop token, and good
  for a year. Opening the page changes nothing; one tap (or the mail app's
  one-click POST) calls `set_link_emails` with the service role after the
  token is checked; "Turn emails back on" undoes it.
- **The switch.** "Emails from DriveRush" at the top of the settings page
  (`my_emails_off`, `set_my_emails`) writes the same row for the person's
  account email. While it is off, each kind's Email switch is shown off and
  kept as it was, for the day they turn emails back on. A person who
  changes their email starts with emails on at the new address.

## Stop only these

Every notification email's block also links "stop only these" to
`/account/notifications/stop?t=<token>`.

- **The token** (`supabase/functions/_shared/email-token.ts`) names the
  person and the kind, signed with HMAC-SHA256 under `EMAIL_TOKEN_SECRET`
  and good for a year. The same Web Crypto code runs in Deno (signing) and
  in the app (`readStopLink`, `app/lib/notifications/stop-token.server.ts`),
  so the site and the function need the same secret. No one can make a link
  for someone else.
- **The page** (`app/routes/account-notification-stop.tsx`) works signed out
  and on any phone. Opening it changes nothing, because mail scanners open
  links. One tap on "Stop these emails" (or the mail app's one-click POST)
  calls `stop_notification_email` with the service role, after the token is
  checked: that kind's email turns off everywhere, and for every school, for
  that person. The in-app switch stays as it was.
- A link that was changed or is over a year old says so, and points to the
  settings page.

## The jobs

`private.setup_jobs()` makes the queues and schedules the pg_cron jobs, by
name, so running it again changes nothing. Queues, jobs and Vault secrets
are data, not schema: the local seed and `npm run setup:production` make
them, and `db diff` never sees them.

| Job                   | When (UTC)               | Does                                                                                                                          |
| --------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `notification-emails` | every minute             | `private.kick_notification_emails`: wakes the Edge Function when emails wait                                                  |
| `notify-daily`        | 03:00 (06:00 in Nairobi) | `private.notify_daily`: passes ending in 7 and 1 days, students quiet a week, students now ready, deals ending within 30 days |
| `notify-follow-ups`   | 15:00 (18:00 in Nairobi) | `private.notify_follow_ups`: the learners' and new owners' follow-up emails ([below](#follow-up-emails))                      |
| `notify-weekly`       | Monday 05:00 (08:00)     | `private.notify_weekly`: the learners' week recap ([nudges](#nudges)), then each school owner's week                          |
| `notify-nudges`       | 16:00 (19:00 in Nairobi) | `private.notify_nudges`: at most one nudge per learner ([below](#nudges))                                                     |
| `prune-notifications` | 00:30                    | `private.prune_notifications`: read notifications after 90 days, unread after 180, sent nudges after 60, in batches           |

The daily job reads only today's window through range indexes
(`learner_subscriptions_ending_idx`, `learner_track_summary_school_quiet_idx`,
`learner_track_summary_school_ready_idx`), never the whole history, and its
dedupe keys make a second run a no-op. `private.set_job_secret` stores a
Vault secret (replacing one of the same name); `npm run setup:production`
sets both, through `scripts/jobs-push.ts`.

## Follow-up emails

Owner, 2026-12-08. After the welcome emails (`welcome_learner`,
`welcome_owner`, `welcome_admin`, queued once by `complete_onboarding` and
by accepting a team invite), a few emails follow
what the person did, never a calendar drip. They are notification kinds
with the email on and the bell off, so each has its switch on the settings
page, its "Stop these emails" link and its dedupe key, and rides the same
queue and Edge Function. `private.notify_follow_ups`
(`supabase/schemas/notifications/functions/notification_follow_ups.sql`)
picks them at 18:00 Nairobi, when learners are free to practise:

| Kind                | Who                                                                                    | When                                                                     | Once?                   |
| ------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------- |
| `test_countdown`    | anyone with a test date on their test card, not yet passed                             | 7 days and 1 day before; the price only a week out, with no pass running | each day, per test date |
| `free_road_done`    | a learner whose next board level needs a pass, active in the last day, no pass running | the aha: the pass at today's price, and their invite link                | once ever               |
| `first_drive`       | onboarded 24 to 48 hours ago, never practised                                          | the day after sign-up                                                    | once ever               |
| `come_back`         | quiet since they last practised (or since sign-up, if they never have)                 | 1, 3, 7, 14 and 30 days on (below)                                       | each step once a spell  |
| `invite_friends`    | three days in a row on their own track                                                 | a win: the referral ask (7 free days a friend's pass)                    | once ever               |
| `school_setup_left` | a school's owner 2 to 3 days after taking it over, school not public                   | what is left, and an offer to set it up together                         | once per school         |

Learner follow-ups skip DriveRush staff and people who run a school
(`private.follow_up_learner`), and nobody gets a follow-up the day after
another (`private.follow_up_recent`, in Nairobi days), the most useful
first, in the order above.

### Keep practising

Owner, 2026-12-10: the `come_back` reminders widen while a learner stays
away, each about twice the gap of the last: 1, 3, 7, 14 and 30 days after
the last day they practised on any track (`private.come_back_step`), then
nothing until they practise again, which starts a new spell from day 1. A
learner who never practised is counted from sign-up: the day after is
`first_drive`, then 3, 7, 14 and 30. Each step goes once a spell (its
dedupe key is the spell's first day and the step). The job sends the latest
step due, so one the two-day cap held back goes a day or two later, unless
a later step is due by then; three days past the last step the spell is
over.

Each step has its own angle (`comeBackWords` in
`supabase/functions/_shared/emails/follow-up-words.ts`), never the same
nudge twice:

| Step    | Practised before                                                                                              | Never practised                    |
| ------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1 day   | the next level is a few minutes (with a streak of 2 or more the day is `streak_at_risk`'s, [Nudges](#nudges)) | (`first_drive`)                    |
| 3 days  | the next level by name, progress saved                                                                        | two minutes to level 1             |
| 7 days  | we saved your place                                                                                           | a week since you joined            |
| 14 days | before the moves fade, the levels already done                                                                | the board is half the NTSA test    |
| 30 days | the last reminder: should we stop?                                                                            | the last reminder: should we stop? |

What the learner's pass says in it:

- A pass running: the day it ends ("every level and the mock test are yours
  until then"); never a price.
- The last pass ended: that it ended and the free levels stay open; at 7
  and 14 days the price to renew, and the button opens `/pass`.
- No pass: the price only at 7 and 14 days and only once the free road is
  done (the next board level needs a pass), as the offer rule of
  `app/lib/pass/offer.ts` asks.
- A test date more than a week ahead leads the email
  (`test_countdown` has the last week).

A learner who passed the NTSA test hears no more, and one told about their
pass ending (`pass_ending_soon`, `pass_ended`) today or yesterday waits a
day. A free level is `private.board_level_free`, which mirrors `levelFree`
(`app/lib/board/paywall.ts`; parity test `test/db/board-level-free.test.ts`).
`private.notify_weekly` sends `school_week` every Monday to the owner of
each active school with students: how many practised, joined and became
ready in the last seven days.

Each part reads only its window through its own index
(`learner_track_summary_own_active_idx` and, for the reminders,
`learner_track_summary_school_quiet_idx`, `learner_track_summary_test_date_idx`,
`profiles_onboarded_at_idx`, `school_members_owner_since_idx`).

The emails are the welcome look (`supabase/functions/_shared/emails/welcome.tsx`:
a hello, steps or numbers, a price box, one button, the invite card, a
"Talk to us" card with the phone and email from
`supabase/functions/_shared/contact.ts`), in the words of
`supabase/functions/_shared/emails/follow-up-words.ts`; `notification.tsx`
picks that look for a follow-up and the plain one for every other kind. A
follow-up's reply goes to the contact email. Every notification email is
tagged with its kind (Resend counts opens and clicks by tag).

The Edge Function sends the notification emails it claims (up to 100) in
one call to Resend's batch (`POST /emails/batch`, `sendEmailBatch` in
`supabase/functions/_shared/send-email.ts`; owner, 2026-12-12), so the
19:00 nudges are a few calls, not minutes of paced sends. The batch's
idempotency key is `notifications/<UTC day>/<hash of its notification ids>`
and every email in it is the same bytes all day (the stop link is signed at
the day's start, `signedAt` in `handler.ts`), so a batch that went but
whose acknowledgements were lost is answered by Resend, not sent again,
when it comes back the same day. How each answer is taken:

| Resend answers                      | The handler                                                    |
| ----------------------------------- | -------------------------------------------------------------- |
| 200                                 | acks every email sent (10 acks at a time)                      |
| 429, 5xx, no answer                 | leaves all of them in the queue for another try                |
| 409, the key used with another body | takes them as sent (the key names exactly these notifications) |
| any other refusal (one bad address) | sends them one by one, so only the bad one fails               |

One by one is also how they go with no Resend key (Mailpit locally) and how
DriveRush's own emails go (a deal notice carries a PDF, which a batch
cannot): each with the key `notification/<id>` (or its own), paced under
Resend's rate limit. Left out on purpose: a retry that crosses midnight UTC,
or is claimed with other emails after a lost acknowledgement, is a new key,
so in that rare case an email can go twice. `npm run emails:preview` draws
every one.

## Nudges

Owner, 2026-12-12. Duolingo-style pulls back to the app, made for a
product people need for about a month: the sprint to the NTSA test. At most
one a day, the most useful one, with one button straight into the work
(`/go/drive`, `/go/redo`, which pick the next level when it is opened;
[streaks.md](streaks.md#where-a-nudges-button-lands-go)),
in cheeky words about the driving, never the person
(`supabase/functions/_shared/emails/nudge-words.ts`, a few wordings a kind
picked by `params.v` so the same nudge never reads the same twice running).
They are notification kinds of the category "Your practice", by push to a
phone that allowed it, else by email ([Web push](#web-push)), each with its
switches and stop link. Everything is in
`supabase/schemas/notifications/functions/notification_nudges.sql`.

**The month (the window).** A learner hears nudges from joining until the
first of: they passed (one `graduated`: share your link with a friend still
learning, then silence), three days after their test date with no result
(one `test_result_ask`; "not yet" and a new date opens it again), 45 days
after joining with no pass running and no test ahead, or 14 days after
their pass ended. Staff and school people never get them.

| Kind                    | When                                                                                          | Priority                      |
| ----------------------- | --------------------------------------------------------------------------------------------- | ----------------------------- |
| `graduated`             | passed the test in the last week (once)                                                       | 0                             |
| `test_result_ask`       | the test date 3 to 10 days gone, no result (once a test)                                      | 0                             |
| `test_pace`             | a test date ahead and 2 levels a day or more to be ready (80% of the levels), or quiet 2 days | 10                            |
| `pass_last_day`         | the pass ends tomorrow and levels are left on its track                                       | 20                            |
| `streak_at_risk`        | practised yesterday, not today, no freeze left: the streak ends at midnight                   | 30 at 7 days or more, else 80 |
| `streak_saved`          | a freeze covered a missed day                                                                 | 30 or 80                      |
| `overtaken_school`      | a classmate who was below them yesterday is above them on the school's week board             | 40                            |
| `friend_overtook`       | a friend (one they invited, or the one who invited them) passed them on Kenya's week board    | 45                            |
| `overtaken`             | the same on Kenya's week board (the top 100, or a fall of 3 places or more)                   | 50                            |
| `week_ending`           | Sunday: 2,000 points (two drives) reach the top 3, 10 or 50                                   | 60                            |
| `streak_milestone_next` | a drive today makes 7, 14 or 30 days in a row                                                 | 70                            |
| `offer_ending`          | the su's offer ends within 2 days, to those the app offers it (never with a pass)             | 90                            |
| `classmates_ahead`      | three or more of their school's current students practised today                              | 92                            |
| `stuck_level`           | a level stopped them 2 to 14 days (`stuck_level_id`), pinned with `/go/redo?id=` (weekly)     | 95                            |
| `streak_lost`           | a streak of 5 days or more ended last night (once a streak)                                   | 100                           |
| `so_close`              | within 1,000 points (one clean task) of the next place, practised in 3 days                   | 110                           |
| `mock_ready`            | every board level done, the mock not passed, a pass on that track (every 4 days)              | 112                           |
| `unit_next`             | a theory chapter finished in 3 days, the next not started: its first lesson (free)            | 115                           |
| `ready_set_date`        | no test date, joined 3 days ago or more (twice at most, 10 days apart)                        | 120                           |
| `class_ready`           | two or more of their school are test-ready and they are under 80% (weekly)                    | 122                           |
| `redo_for_points`       | a passed drive at 700 of 1,000 or less: redo it for the difference (every 5 days)             | 125                           |
| `fix_mistakes`          | three or more theory questions weak in the last 3 weeks: `/theory/mistakes` (weekly)          | 127                           |
| `signs_progress`        | trained signs, some of the catalog's signs still unknown, 3 days without them (weekly)        | 128                           |
| `pass_idle`             | a pass running and 4 quiet days (weekly)                                                      | 130                           |
| `other_course`          | 3 days of practice on the board or the theory, never the other (once)                         | 140                           |
| `week_recap`            | Monday 08:00: where they finished last week, or "fresh week, empty board"                     | (Monday)                      |

The kinds from `classmates_ahead` down that are not about a pass or the
leaderboard go only to learners who practised in the last 7 days (warm).
A learner's school is the one the leaderboards show (their latest current
enrolment). Classmates who practised today are counted once a run from the
day's activity (`learner_daily_activity_day_idx`) and their links.

**Who gets one.** Not practised today; nothing from the follow-ups, the
pass notices or another nudge today (Nairobi day); fewer than three nudges
unanswered since they last practised (then nothing until they practise);
fewer than four in seven days. The closing words (`graduated`,
`test_result_ask`) skip the backoff. A kind sent in the last three days goes
behind every other that applies (variety: its priority plus 1,000).

**The weighted pick** (owner, 2026-12-12). Before choosing, the run records
what the last three days of nudges brought back (`public.nudge_outcomes`,
`private.record_nudge_outcomes`): per Nairobi day and kind, how many were
sent and how many of those learners practised within 24 hours of theirs
(their `learner_daily_activity`). Each kind's rate over 30 days, pulled
toward the overall rate by 20 imaginary sends so a rare kind barely moves,
shifts its priority by 10 for every 10 points it beats or trails the
overall rate, at most 25 either way. The urgent kinds keep their places
(priority 30 or less: the window's closing words, `test_pace`,
`pass_last_day`, a streak of a week or more), and a weighed kind never
moves above them. With no history the order is the table's. To see the
rates:

````sql
select kind, sum(sent) as sent, sum(returned) as back,
       round(100.0 * sum(returned) / nullif(sum(sent), 0)) as rate
  from public.nudge_outcomes where day >= current_date - 30
 group by kind order by rate desc;
``` The lowest priority wins.

**The rival** is the nearest learner now above them who was below them at
the last run (for `friend_overtook`, the nearest such friend: `profiles.referred_by`
either way), named as the boards name them: `@username`, or `@m****` for a
private profile (`private.shown_username`). Places come from
`learner_board_standings` ([leaderboards.md](leaderboards.md)), refreshed at
the start of the run.

**The streak** is the phone's when it is as new as the server's (the phone
knows the freezes: `blob_streak_freezes`, synced from the `streak` store),
else the server's. Missed days a freeze covers keep it alive, as on the
phone (`app/lib/practice-streak.ts`).

**Cheap by design** (owner, 2026-12-12: efficient queues, crons and
functions). One statement: this month's learners off their own indexes
(`learner_track_summary_own_active_idx`, `_school_quiet_idx`,
`_test_date_idx`, `profiles_onboarded_at_idx`,
`learner_subscriptions_ending_idx`), what they were sent lately grouped once,
every kind as a join, the first row per learner (`distinct on`); then one
insert and one `pgmq.send_batch` (`private.send_nudges`, the dedupe key
`nudge:<user>:<day>`), and the Edge Function woken once. Never a loop with a
query per learner, never a count per learner on the boards. On the local
demo (530 learners) the run takes about 170 ms; with 20,000 synthetic
learners, choosing takes about 0.8 s and writing 15,800 nudges and their
queue messages about 2.4 s, once a day. Sent nudges are pruned after 60
days, as far back as the job ever looks.

## Settings

| Setting                        | Where                                                   | What                                                              |
| ------------------------------ | ------------------------------------------------------- | ----------------------------------------------------------------- |
| `NOTIFICATION_EMAILS_SECRET`   | the Edge Function (secrets) and Vault                   | the bearer secret pg_cron sends                                   |
| `EMAIL_TOKEN_SECRET`           | the Edge Function and the site (Netlify), the same value | signs and checks stop links; change it and old links stop working |
| `RESEND_API_KEY`, `EMAIL_FROM` | the Edge Function only (the site sends no email)        | how emails are sent                                               |
| `SITE_URL`                     | the Edge Function                                       | the site the email's links open                                   |
| `VAPID_KEYS`, `VAPID_SUBJECT`  | the Edge Function only                                  | signs web pushes; without them a push goes as an email            |
| `VAPID_PUBLIC_KEY`             | the site (Netlify), sent to the browser                 | the key a phone subscribes with: the pair's public half           |

Locally they are in `supabase/functions/.env`; live, `npm run setup:production`
sets them ([deploying.md](deploying.md)).

## Adding a kind

1. Add it to `KINDS` in `supabase/functions/_shared/notification-kinds.ts`:
   `key`, `audience`, `category`, the defaults (`inApp`, `email`), `roles`
   for a school kind, the words for the settings page (`label`,
   `description`) and for the bell and the email (`title`, `body`, from
   `params` only).
2. Run `npm run notifications:build` and commit the JSON and the seed.
3. Make it: a case in `private.route_audit_event` for an audit action (an
   action of its own first: [audit.md](audit.md#adding-an-action)), or a loop
   in `private.notify_daily` for something time brings. Pass a `path` on the
   site, `params` with names and numbers only, and a dedupe key that is the
   same for the same thing.
4. `npm run db:diff -- <name>` for the new migration, then `npm run db:reset`.
5. Tests: who hears and who does not in
   `supabase/tests/database/notifications.test.sql` (or
   `supabase/tests/database/notification_jobs.test.sql` for a daily one),
   and the words in `app/lib/notifications/kinds.test.ts`.

To take a kind out, remove it from `KINDS` and rebuild: the next sync
retires it.
````
