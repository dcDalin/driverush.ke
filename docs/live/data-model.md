# Live classes: the data model

What live classes add to Supabase: tables, enums, functions, policies, grants,
audit actions, notifications, emails and jobs. Everything follows the house
rules in `supabase/schemas/README.md`: schema first, one folder per area,
client grants only in `supabase/schemas/_grants/`, a row in
`supabase/tests/database/000_security_manifest.test.sql` for every new
function and table, `private.audit` for every change in a school, and emails
queued in the same transaction with `private.queue_email`.

The new area is `supabase/schemas/live/<area>/` (`enums`, `tables`,
`functions`, `rls`, `triggers`), loaded after `billing` and `students` in
`supabase/config.toml`'s `schema_paths`. A schema change goes through
`npm run db:diff -- <name>` as always.

Names below are the plan; the columns are what each table needs, with the
checks that matter.

## Changes to tables that exist

### `school_deals`: the live percentage

```sql
alter table public.school_deals
  add column live_percent smallint
    check (live_percent is null or live_percent between 1 and 20),
  add check (driverush_percent + coalesce(live_percent, 0) <= 60);
```

- A deal with `live_percent` is a **live deal**: live classes are on for the
  school while it is in force and accepted.
- The table stays append-only. Opting in or out is a new deal. As built
  (2026-12-19): its own switches, `school_set_live` (the owner) and
  `admin_set_school_live` (staff), through `private.set_live_deal`;
  `admin_set_school_deal` keeps its arguments and carries the live
  percentage of the deal in force on.
- The 1 to 20 range and the 60 ceiling are the table's hard checks; the su's
  narrower range and ceiling in `live_settings` are checked by the switch
  (`percent_out_of_range`, `live_over_ceiling`), so they change without a
  migration.

### `payments`: the live part of each pass

```sql
alter table public.payments
  add column live_percent smallint
    check (live_percent is null or live_percent between 1 and 20),
  add column live_share_kes integer not null default 0
    check (live_share_kes >= 0),
  add check (live_share_kes <= driverush_share_kes),
  add check (live_share_kes = 0 or school_id is not null);
```

- `live_share_kes` is **inside** `driverush_share_kes`, so the existing check
  `driverush_share_kes + school_share_kes = amount_kes` holds unchanged.
- `start_pass_checkout` fixes both at checkout from the deal in force:
  `private.live_cut_kes(school, price)` = the price × the live percentage,
  rounded down to the shilling (`private.percent_of`, as `private.deal_cut_kes`
  does).
- The ledger: as built (2026-12-19) the live part stays inside the platform
  fee (4020) with the cut; the live revenue line is read from
  `payments.live_share_kes`. Its own revenue account is a later change
  ([status.md](status.md#3-phase-2-the-live-deal-and-the-hours-built-2026-12-19-not-pushed)).
- `private.paystack_school_details` (read by `private.paystack_expected`)
  gives the subaccount `percentage_charge` = deal + live percentage. `payments/paystack-sync.ts` then updates Paystack as
  it does today.

### `school_role`: instructors (proposed)

```sql
alter type public.school_role add value 'instructor';
```

An instructor is invited onto a school's team like an admin
(`school_add_admin` gains the role), sees the school's live classes, runs the
ones they host, sees attendance for their classes, and nothing else: no
students' progress, money, team, branches or profile. Every policy that reads
`private.my_school_ids()` today is checked so an instructor does not gain an
admin's reach (`private.my_school_ids()` stays owner and admin; a new
`private.my_live_school_ids()` adds instructors). Open:
[open-questions.md](open-questions.md).

## New enums

| Enum                    | Values                                                     |
| ----------------------- | ---------------------------------------------------------- |
| `live_class_status`     | `scheduled`, `live`, `ended`, `cancelled`                  |
| `live_class_end_reason` | `host`, `no_host`, `overtime`, `not_started`, `deal_ended` |
| `live_audience`         | `school`, `branch`, `list`                                 |
| `live_role`             | `host`, `cohost`, `learner`, `support`                     |
| `live_recording_status` | `recording`, `ready`, `failed`, `deleted`                  |

## Tables

### `live_settings` (one row, the su's)

| Column                                 | Type         | Start | Meaning                                                    |
| -------------------------------------- | ------------ | ----- | ---------------------------------------------------------- |
| `live_percent_default`                 | smallint     | 10    | The live percentage staff start from                       |
| `live_percent_min`, `live_percent_max` | smallint     | 1, 20 | The range staff may set                                    |
| `total_percent_max`                    | smallint     | 60    | Deal plus live, at most                                    |
| `spend_share`                          | numeric(3,2) | 0.50  | s in [economics.md](economics.md#the-weekly-hours-formula) |
| `learner_hour_kes`                     | numeric(6,2) | 1.50  | c                                                          |
| `max_learners`                         | smallint     | 200   | The cap                                                    |
| `min_weekly_class_hours`               | numeric(3,1) | 1.0   | The minimum                                                |
| `first_month_weeks`                    | smallint     | 4     | Weeks a new live school counts every pass                  |
| `recording_days`                       | smallint     | 30    | How long recordings are kept                               |
| `updated_by`, `updated_at`             |              |       |                                                            |

One row (a check on a constant key). Changed only by `admin_set_live_settings`
(the su), each change in `platform_audit_events`.

### `live_classes`

| Column                                          | Type                    | Notes                                                             |
| ----------------------------------------------- | ----------------------- | ----------------------------------------------------------------- |
| `id`                                            | uuid                    |                                                                   |
| `school_id`                                     | uuid                    | Not null                                                          |
| `branch_id`                                     | uuid                    | Set when the audience is a branch                                 |
| `series_id`                                     | uuid                    | Shared by the classes of one repeating schedule                   |
| `title`                                         | text                    | 3 to 80 characters                                                |
| `description`                                   | text                    | Up to 500                                                         |
| `host_user_id`                                  | uuid                    | The scheduled host                                                |
| `starts_at`                                     | timestamptz             |                                                                   |
| `planned_minutes`                               | smallint                | 15 to 240                                                         |
| `max_learners`                                  | smallint                | 1 to the cap                                                      |
| `audience`                                      | `live_audience`         |                                                                   |
| `recording`                                     | boolean                 | Default true (proposed)                                           |
| `scene_id`                                      | uuid                    | A scene to load when the host opens the class                     |
| `status`                                        | `live_class_status`     |                                                                   |
| `started_at`, `ended_at`                        | timestamptz             | Set by the Durable Object through `live_class_started` / `_ended` |
| `end_reason`                                    | `live_class_end_reason` |                                                                   |
| `cancelled_at`, `cancelled_by`, `cancel_reason` |                         |                                                                   |
| `created_by`, `created_at`, `updated_at`        |                         |                                                                   |

Checks: `branch_id` set exactly when the audience is `branch`; `ended_at`
after `started_at`; the status and its timestamps agree. Indexes on
`(school_id, starts_at)`, `(host_user_id, starts_at)` and a partial index on
`starts_at` where the status is `scheduled` or `live` (reminders and the
dashboard read only those). An exclusion constraint stops one host having two
overlapping scheduled classes.

### `live_class_staff`

Co-hosts named in advance: `class_id`, `user_id`, `role` (`host` or `cohost`).
The scheduled host has a row too, so "who may host" is one table.

### `live_class_invitees`

Only for `audience = 'list'`: `class_id`, `user_id`, `added_at`. Learners are
chosen from the school's current students (`private.link_is_current`).

### `live_attendance`

One row per connection: a learner who drops and rejoins has two rows.

| Column            | Type        | Notes                                                                  |
| ----------------- | ----------- | ---------------------------------------------------------------------- |
| `id`              | uuid        |                                                                        |
| `class_id`        | uuid        |                                                                        |
| `school_id`       | uuid        | Copied, for policies and the allowance's index                         |
| `user_id`         | uuid        |                                                                        |
| `role`            | `live_role` |                                                                        |
| `joined_at`       | timestamptz |                                                                        |
| `left_at`         | timestamptz | Null while connected                                                   |
| `counted_seconds` | integer     | The seconds while the class was live (the waiting room is not counted) |
| `device`          | text        | `phone`, `tablet` or `laptop`                                          |
| `data_saver`      | boolean     | Ever on during the row                                                 |
| `turns`           | smallint    | Times they drove                                                       |
| `drove_seconds`   | integer     |                                                                        |
| `faults`          | smallint    | Referee calls while they drove                                         |

Index `(school_id, joined_at)` for the allowance and `(class_id)` for reports.
Written only by the Durable Object (service role).

### `live_poll_answers`

`class_id`, `poll_id` (the Durable Object's), `user_id`, `kind`, `answer`
(jsonb), `correct` (boolean, null when the poll has no right answer),
`answered_at`. Written in one batch at the end of each poll. The questions and
counts also go into the recording's events file.

### `live_scenes`

| Column                                   | Type  | Notes                                                                                    |
| ---------------------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `id`                                     | uuid  |                                                                                          |
| `school_id`                              | uuid  | Null for DriveRush's starter scenes                                                      |
| `name`                                   | text  | 1 to 60 characters, unique per school                                                    |
| `scene`                                  | jsonb | A `BoardState` ([realtime-protocol.md](realtime-protocol.md#the-document)), under 200 KB |
| `created_by`, `created_at`, `updated_at` |       |                                                                                          |

### `live_recordings`

`class_id` (primary key), `audio_key` and `events_key` (the R2 object names),
`audio_seconds`, `bytes`, `status` (`live_recording_status`), `ready_at`,
`expires_at` (ready plus `recording_days`), `deleted_at`.

## Functions

### For people (granted to `authenticated`)

| Function                                                        | Who                                         | What it does                                                                                                                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `live_join_check(p_class_id)`                                   | Anyone signed in                            | Called by the Worker as the person. Answers role, display name, school, class status, or a reason: `no_pass`, `not_invited`, `not_student`, `ended`, `cancelled`, `live_off`, `no_hours`, `not_onboarded` |
| `my_live_classes()`                                             | Anyone signed in                            | Today's, upcoming and recent classes for this person, as learner or staff, with recordings they may watch                                                                                                 |
| `school_live_classes(p_school_id, p_when)`                      | Owner, admin, instructor                    | The dashboard's list: upcoming, live or past                                                                                                                                                              |
| `school_schedule_live_class(...)`                               | Owner, admin                                | One class, or a series (weekdays, time, weeks). Checks the live deal, the host's overlaps, the audience. Audits, queues the invite emails                                                                 |
| `school_update_live_class(...)`                                 | Owner, admin                                | Title, time, length, host, audience, recording. Emails invited learners when the time changes                                                                                                             |
| `school_cancel_live_class(p_class_id, p_reason)`                | Owner, admin                                | Cancels; emails invited learners                                                                                                                                                                          |
| `school_live_allowance(p_school_id)`                            | Owner, admin, instructor                    | This week's hours: total, used, left, overrun carried, and next week's estimate                                                                                                                           |
| `school_live_attendance(p_school_id, p_class_id)`               | Owner, admin; instructors for their classes | Who came, for how long, turns, faults, poll answers; also as CSV                                                                                                                                          |
| `live_scenes(p_school_id)`                                      | Owner, admin, instructor                    | The school's scenes and the starter scenes                                                                                                                                                                |
| `school_save_live_scene(...)` / `school_delete_live_scene(...)` | Owner, admin, instructor                    | Audited                                                                                                                                                                                                   |
| `live_can_watch(p_class_id)`                                    | Anyone signed in                            | Called by the Worker before serving a recording                                                                                                                                                           |
| `admin_set_live_settings(...)`                                  | The su                                      | Changes `live_settings`; recorded in `platform_audit_events`                                                                                                                                              |

### For the Durable Object (granted to `service_role` only)

| Function                                                                          | What it does                                                                        |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `live_class_started(p_class_id, p_by)`                                            | Status to `live`, `started_at`; audits; notifies invited learners that it started   |
| `live_class_ended(p_class_id, p_reason)`                                          | Status to `ended`, `ended_at`, `end_reason`; closes open attendance rows; audits    |
| `live_attendance_open(p_class_id, p_user_id, p_role, p_device)`                   | A new row; answers its id                                                           |
| `live_attendance_close(p_id, p_left_at, p_stats)`                                 | Closes a row with its counted seconds and stats                                     |
| `live_attendance_batch(p_rows)`                                                   | Many rows at once, for writing what was kept while Supabase was down                |
| `live_learner_removed(p_class_id, p_user_id, p_by, p_ban)`                        | Audits a removal                                                                    |
| `live_poll_answers_save(p_class_id, p_poll)`                                      | One poll's answers                                                                  |
| `live_recording_ready(p_class_id, p_audio_key, p_events_key, p_seconds, p_bytes)` | Marks it ready; notifies the class                                                  |
| `live_recordings_expired()`                                                       | The recordings past `expires_at`, for the Worker's daily clean-up to delete from R2 |
| `live_recording_deleted(p_class_id)`                                              | Marks it deleted                                                                    |

The Durable Object calls them with the Supabase secret key from the Worker's
secrets, never from a browser.

### Private

| Function                                               | What it answers                                                                                                                                     |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `private.live_percent(p_school_id)`                    | The live percentage of the deal in force, or null                                                                                                   |
| `private.live_cut_kes(p_school_id, p_price_kes)`       | The live part of a pass at that price, rounded down                                                                                                 |
| `private.school_live_on(p_school_id)`                  | A live deal in force and accepted, the school active and taking payments                                                                            |
| `private.my_live_school_ids()`                         | Schools where I am owner, admin or instructor                                                                                                       |
| `private.live_week_start(p_at)`                        | The Monday 00:00 Nairobi time of the week containing `p_at`                                                                                         |
| `private.live_allowance(p_school_id, p_week_start)`    | L, B, S, the learner-hours used, the overrun carried in, the active students, H, and H left ([economics.md](economics.md#the-weekly-hours-formula)) |
| `private.live_learner_may_join(p_class_id, p_user_id)` | The learner rules: a current student, a running pass on the school's track, in the audience                                                         |

`private.live_allowance` is the only home of the formula. Its mirror for the
screens, packages/live-protocol/src/allowance.ts, has a parity test against
it, like `test/db/deal-cut.test.ts`.

## Policies

- **No client writes any live table.** Every change goes through a function
  above.
- `live_classes`: readable by members of the school (`private.my_live_school_ids()`),
  by DriveRush staff, and by learners for classes they may join (through
  `private.live_learner_may_join`, wrapped for speed as the other policies are).
- `live_attendance` and `live_poll_answers`: the school's owner and admins,
  instructors for their classes, the learner for their own rows, staff.
- `live_scenes`: the school's owner, admins and instructors; starter scenes to
  all of them.
- `live_recordings`: through `live_can_watch` only.
- `live_settings`: readable by staff, written by the su's function.

## Audit actions

Every change in a school writes one row in `school_audit_events` through
`private.audit` ([audit.md](../audit.md)):

| Action                                    | By                       | From / to recorded             |
| ----------------------------------------- | ------------------------ | ------------------------------ |
| `live_class_scheduled`                    | Owner, admin             | Class id, time, host, audience |
| `live_class_changed`                      | Owner, admin             | The fields changed             |
| `live_class_cancelled`                    | Owner, admin, system     | Reason                         |
| `live_class_started`                      | Host or co-host          |                                |
| `live_class_ended`                        | Host, system             | Reason                         |
| `live_learner_removed`                    | Host or co-host          | Learner, banned or not         |
| `live_scene_saved` / `live_scene_deleted` | Owner, admin, instructor |                                |

The live deal is audited as deals already are.

## Notifications and emails

New kinds in `supabase/functions/_shared/notification-kinds.ts` (then
`npm run notifications:build`), routed by `private.notify`
([notifications.md](../notifications.md)):

| Kind                   | Who hears                   | Bell | Email | When                                 |
| ---------------------- | --------------------------- | ---- | ----- | ------------------------------------ |
| `live_class_scheduled` | Invited learners            | yes  | yes   | Scheduled (a series sends one email) |
| `live_class_changed`   | Invited learners            | yes  | yes   | The time changed                     |
| `live_class_cancelled` | Invited learners            | yes  | yes   | Cancelled                            |
| `live_class_reminder`  | Invited learners, the host  | yes  | yes   | A day before, and 15 minutes before  |
| `live_class_started`   | Invited learners not yet in | yes  | no    | The host started it                  |
| `live_recording_ready` | The class                   | yes  | no    | The recording is ready               |
| `live_hours_low`       | Owner, admins               | yes  | yes   | 20% of the week's hours left         |
| `live_class_missed`    | Owner, the host             | yes  | no    | A class never started                |

New React Email components in `supabase/functions/_shared/emails/`:
LiveClassInvite, LiveClassChanged, LiveClassCancelled, LiveClassReminder, each
with the class's link and an `.ics` attachment to add it to a calendar. The
DealNotice and the agreement PDF gain a live classes section when the deal has
a live percentage.

## Jobs

| Job                             | Where                                 | Every      | What                                                                                  |
| ------------------------------- | ------------------------------------- | ---------- | ------------------------------------------------------------------------------------- |
| `private.live_reminders()`      | pg_cron (`private.setup_jobs`)        | 5 minutes  | Queues the day-before and 15-minute reminders, once each                              |
| `private.live_missed_classes()` | pg_cron                               | 15 minutes | A class 2 hours past its planned end and never started becomes `ended`, `not_started` |
| `private.live_hours_watch()`    | pg_cron                               | Hourly     | `live_hours_low` once a week per school                                               |
| Recording clean-up              | Cloudflare Cron Trigger on the Worker | Daily      | Deletes expired recordings from R2, then `live_recording_deleted`                     |

## Realtime for the dashboard

The school dashboard already listens on `school:<id>`
(`app/lib/realtime/use-live-revalidate.ts`). The live functions send on it when
a class is scheduled, changed, started or ended, so "Live now" appears without
a reload. Nothing in a class uses Supabase Realtime.

## Tests

- pgTAP for every function: who may call it, what it refuses, the audit row,
  the email queued (`supabase/tests/database/<nnn>_live_*.test.sql`).
- The security manifest's rows for every new table and function.
- Parity: the allowance (`private.live_allowance` against
  packages/live-protocol/src/allowance.ts) and the live cut
  (`private.live_cut_kes` against the app's version).
- The pen test (`npm run test:security`) gains attacks on the new functions: a
  learner calling the service-role functions, a learner of school A reading
  school B's classes, a learner joining without a pass.

More in [testing.md](testing.md).
