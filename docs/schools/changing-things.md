# Changing the schools platform

**Audience: developers.** How to make each kind of change safely, and what
else must move with it. Read [how-it-works.md](how-it-works.md) first, and
keep [reference.md](reference.md) open. The app-wide patterns are in
[../forms-and-data.md](../forms-and-data.md) and
[../database-access.md](../database-access.md).

## 1. The schema change loop

The database is declared in `supabase/schemas/` and loaded in the order of
`schema_paths` in `supabase/config.toml`. The house rules for every file are
in `supabase/schemas/README.md`.

The baseline migration (`supabase/migrations/20261124080000_baseline.sql`)
is live on driverush.ke (owner, 2026-12-08), so it is never rebuilt
(`npm run db:baseline` refuses) and a migration already on `main` is never
edited: Supabase's GitHub integration applies each new file once, on the
push ([deploying.md](../deploying.md#a-schema-change)). Every change is a
new migration:

1. Edit the schema files, never the database by hand. A new file goes into
   `schema_paths` in its place: extensions and `private` first, then enums
   and tables, then functions, triggers and policies, then `_grants/`, then
   `storage/`.
2. Write the migration from the difference, and read it:

   ```bash
   npm run db:diff -- <name>
   ```

3. Rebuild the local database (it re-runs the migrations and the test
   personas):

   ```bash
   npm run db:reset
   ```

4. Regenerate `app/database/types/database.ts` (never edit it by hand):

   ```bash
   npm run db:gen-types
   ```

5. Let the seed see the new shape:

   ```bash
   npm run db:sync
   ```

6. Run the database suites:

   ```bash
   npm run test:db
   ```

7. Check that the schema files and the migrations agree:

   ```bash
   npm run db:diff:check
   ```

8. Keep the advisors and function bodies clean:

   ```bash
   npm run db:advisors
   ```

   ```bash
   npm run db:lint
   ```

Then bring the full demo back with `npm run db:seed -- --yes`; the console
e2e needs it.

Commit the schema files and the migration together. The pre-push hook
checks the migrations are append-only and build exactly the schema files.

`db diff` writes tables, columns, indexes and policies. It misses function
bodies, grants, comments and CHECK changes: copy each changed schema file's
part into the migration verbatim, under a `-- ── supabase/schemas/<path>`
header. A function whose arguments change needs a `drop function` of the old
signature in the migration too, because `create or replace` with new
arguments makes a second function beside the old one.

**Reference rows** every database needs (the plans) are not schema: they live
in `supabase/migrations/20261124080100_reference_plans.sql`, which is
idempotent and updates a plan that exists. The seed re-runs every
`*_reference_*.sql` migration after its reset. Rows in `storage.*` (the
bucket), which `db diff` cannot see, are idempotent inserts in
`supabase/schemas/storage/school_media_bucket.sql`.

## 2. Security for a new function or table

Every function and table is closed until it is granted, and pgTAP fails when
the grants, the manifest and the code disagree.

**A function a client calls:**

1. The owner-rights body lives in `private` (`security definer`,
   `set search_path = ''`, every name schema-qualified), with a
   `security invoker` wrapper of the same name in `public`. Both open with
   the Access, Guard and Callers header and have a one-line
   `comment on function`.
2. The body checks the caller with a `private` helper
   (`private.can_manage_school`, `private.can_manage_branch`,
   `private.is_staff`, `private.is_su`, all in
   `supabase/schemas/schools/functions/school_access.sql` and
   `supabase/schemas/profiles/functions/platform_roles.sql`). A refusal raises
   `42501`, a business rule `P0001` with a short token, a missing row `P0002`.
3. Grant both in `supabase/schemas/_grants/function_privileges.sql`, with the
   argument types. A file's own trailer only revokes from `public` and grants
   to `service_role`.
4. Add a row for each to `tests.function_access` in
   `supabase/tests/database/000_security_manifest.test.sql`.
5. Add a refusal probe to
   `supabase/tests/database/security_function_guards.test.sql`: its name in
   the `probed` list, a call as someone it must refuse and one as someone it
   must serve, and the `plan(...)` count raised to match. The file fails on a
   guarded function without a probe.
6. A new refusal token gets a sentence in `REASONS` in
   `app/database/result.ts`, so a toast reads as English.
7. A function that changes a school calls `private.audit(...)` once it has
   made the change, in the same transaction, with ids only in `detail`. A
   new kind of change is a new `school_audit_action` value
   ([../audit.md](../audit.md#adding-an-action)). If someone should hear of
   it, route it to a notification kind
   ([../notifications.md](../notifications.md#adding-a-kind)).

**A table:**

1. Row level security on, with an `ACCESS` block at the top of its `rls/`
   file, one policy per client read named `"<table>: <what>"`, and helpers
   called as `(select private.is_staff())`. A policy about school membership
   calls a `private` helper, never the membership table. A table no client
   may touch gets a `"<table>: clients no access"` policy.
2. Every foreign key gets a covering index
   (`supabase/tests/database/security_advisors.test.sql` checks).
3. Grants only in `supabase/schemas/_grants/table_privileges.sql`, by column
   where some columns are private.
4. Rows in `tests.table_access` and `tests.policy_access` in the manifest,
   and its cases in `supabase/tests/database/security_rls_matrix.test.sql`.

Clients write directly only their own profile name and avatar, their own
`learner_progress`, and (staff only) livery content and the bucket. Every
other write is a function.

## 3. Adding a field to a school's profile

A worked example: a new profile field the owner edits and the public page
shows. Every step names the file that changes; follow how `tagline` goes
through each one.

1. **Column.** Add it, with its CHECK, to
   `supabase/schemas/schools/tables/school_profiles.sql`.
2. **Writing it.** Add a parameter to `private.school_update_profile` and its
   `public` wrapper in `supabase/schemas/schools/functions/school_profiles.sql`.
   The signature changes, so update it everywhere it is named with its
   argument types: `supabase/schemas/_grants/function_privileges.sql`, both
   rows in `supabase/tests/database/000_security_manifest.test.sql`, and the
   calls in `supabase/tests/database/security_function_guards.test.sql`.
3. **Reading it.** If the public may see it, add it to the column grant on
   `school_profiles` in `supabase/schemas/_grants/table_privileges.sql` and to
   that table's row in the manifest. If the board or the public page needs
   it, add it to the profile that `private.board_schools()` builds in
   `supabase/schemas/schools/functions/school_liveries.sql`. Keep the manifest
   small: `board_schools()` goes to every visitor.
4. **The loop** in section 1, which regenerates the types.
5. **Data layer.** Add it to the select in `getSchoolProfile`
   (`app/database/schools/queries.ts`) and to the argument of
   `updateProfile` (`app/database/schools/mutations.ts`).
6. **Schema.** Add the rule to `UpdateProfileSchema` in `app/schemas/school.ts`,
   the same rule the CHECK holds. If the manifest carries it, add it to
   `packages/board-3d/src/school-schema.ts`, which parses `board_schools()`.
7. **Form and page.** The field in the edit modal,
   `app/routes/school/profile-edit.tsx`, and its value in
   `app/components/school/profile-panel.tsx`. The console reuses both pages
   through `SchoolScopeProvider` (`app/lib/school/use-school.tsx`), so staff
   get it too. The `update-profile` case in `app/lib/school/action.server.ts`
   needs no change unless the field needs shaping, as `socials` does.
8. **Public page.** `toPublicSchool` in `app/lib/school/public-profile.ts`,
   then `app/components/school/public-school.tsx` (and its structured data,
   if it belongs there).
9. **Seed.** A value per school in `seed/src/data/school-profiles.ts`, passed
   by `seed/src/steps/media.ts`.
10. **Tests.** A pgTAP case in `supabase/tests/database/school_media.test.sql`
    (who reads it, who may write it), a save and read in
    `test/routes/school-profile.test.ts`, and `app/schemas/schemas.test.ts`
    and `app/lib/school/public-profile.test.ts` for the rule and the shaping.

If the field should decide whether a school is public, change
`private.is_active_school` (`supabase/schemas/schools/functions/school_access.sql`)
and `app/database/schools/readiness.ts` together, with their tests
(`supabase/tests/database/school_setup.test.sql`,
`app/database/schools/readiness.test.ts`). Both lists, the owner's "Get your
school ready" and the console's Set-up, read the second.

## 4. Adding a dashboard action

Every change on `/school/:schoolId` goes through one function,
`schoolAction` in `app/lib/school/action.server.ts`, by its `intent`.

1. **Database.** The function that makes the change, with its security rows
   (section 2).
2. **Data layer.** One function in `app/database/schools/mutations.ts`,
   returning a `Result` (`toResult`).
3. **Schema.** A zod schema in `app/schemas/school.ts` with
   `intent: z.literal("<your-intent>")`. A one-tap change joins a
   discriminated union such as `StudentActionSchema` or `MemberActionSchema`.
4. **Action.** A `case` in `schoolAction`: a form goes through the `form`
   helper (honeypot, then the schema, then the data function); a one-tap
   change parses `formFields(formData)` with its union. Add its toast to
   `DONE`.
5. **Who may.** The action refuses non-members and, for staff, every intent
   outside `STAFF_INTENTS`. Add yours there only if DriveRush staff may do it
   for a school in set-up. Students, the price and the bank never go there,
   and the database refuses staff on students too.
6. **Route.** A change with a form is a modal route over its page: register
   it under its page in `app/routes.ts`, give it an `action` that opens with
   `requireUser` and hands to `schoolAction`, and draw it with
   `RouteModal` and `useServerForm` (as `app/routes/school/branch-add.tsx`),
   or `ModalForm` / `ConfirmModal` from `app/components/console/route-modal.tsx`.
   Every server form carries `<HoneypotInputs />`. A one-tap change is a
   button with `useInlineAction` (`app/lib/forms/use-inline-action.ts`),
   posting plain fields. If staff may do it too, register the same file under
   the console school as well, with its own route `id`.
7. **Emails** are queued by the database function itself, never while the
   school is in set-up. See section 8.
8. **The trail.** The database function writes its audit row
   (section 2, step 7), so the Activity page and the notifications follow
   with no app code.

A refusal answers 400 so the page does not reload; `dataWithSuccess` and
`dataWithError` (`app/lib/forms/toast.server.ts`) leave the toast, which the
shell reads from `/api/flash`.

**A new page** of the dashboard is a child route of
`app/routes/layouts/school-layout.tsx` with no loader: it reads the frame's
data through `useSchool()`. Data it needs is read once in
`app/lib/school/load.server.ts`. Its menu entry is in `app/lib/school/nav.ts`.

## 5. Adding a console action

Console changes go through `consoleAction` in `app/lib/console/action.server.ts`.

1. A data function in `app/database/console/mutations.ts` (or the domain it
   belongs to), and a schema in `app/schemas/console.ts`.
2. A branch in `consoleAction` for the intent. Each console route's own
   loader opens with `getRequestClient` and reads the console gate
   (`consoleGateOf`, `app/lib/console/gate.server.ts`; asked once per
   request by the layout's middleware), which lets in su and admin on a
   password or Google session. Its action opens with `requireStaff`.
3. **su only?** Check `isSuRole` before anything else happens, as
   `set-up-payments` and the ledger's intents do, and make the database
   check `private.is_su` too.
4. A modal route over its tab, registered under `routes/console/school.tsx`
   in `app/routes.ts`, drawn with `ModalForm` or `ConfirmModal`. Tabs have no
   loader and read `useConsoleSchool()`.
5. A new console section is a page under
   `app/routes/layouts/console-layout.tsx` with its entry in
   `app/lib/console/nav.ts`, built from `app/components/console/shell.tsx`
   (`PageHeader`, `Section`, `StatTile`). Lists keep their search, filters
   and page in the address (`app/lib/ui/use-list-params.ts`,
   `app/components/list/`).

## 6. Adding a school or a livery

A school and its look are data, not code: no commit and no deploy.

- **A school:** staff create it in the console and set it up
  ([media.md](media.md#setting-up-a-new-school)).
- **A livery:** the art in `scripts/sponsor-art/`, built into
  `seed/fixtures/liveries/<slug>/` by `npm run build:sponsors <slug>`, its
  thumbnails (`npm run build:car-thumbs`), then uploaded from the console
  or with `npm run livery:publish`. A roof
  board is optional. Step by step:
  [livery-generation.md](livery-generation.md).
- **A partner's exclusive livery** (a ride-hailing app, a brand): a
  promotion with the saloon's wrap and, if their cars have one, a roof
  board ([promotions.md](promotions.md),
  [livery-generation.md](livery-generation.md#2-two-kinds-of-livery)).
- **A sponsor's public page** (the guide and its map of listed branches) is
  code: `app/lib/driving-school-pages.ts` and
  `app/lib/driving-school-branches.ts`.

Never put a school's art back in `public/`.

## 7. Changing a price rule

The DriveRush su runs prices from the console (owner, 2026-12-06;
`/console/pricing`, [payments.md](payments.md#prices-the-su-runs-owner-2026-12-06)):
the own passes' list prices, offers on them (the launch's KES 10 month),
and the school pass's terms (the self-enrolment fee and its Paystack
cover, `default_percent` for a new school's first deal, `deal_months`
and `min_school_price_kes`, the lowest price any school may set). Every change is audited in
`public.platform_audit_events`. No migration or code change is needed.

The plan rows in `supabase/migrations/20261124080100_reference_plans.sql`
are only the first values now: the month pass (`learner_pass`), the
three-month pass (`learner_pass_3m`), the school pass and `staff_grant`
(free time, not sold), with `learner_extension` switched off. A pass's
length (`period`, a calendar month or three) is still changed there:
that file ran on the live project, so a change is a new idempotent
`*_reference_*.sql` migration.

What DriveRush keeps of one school's passes is not a price rule but that
school's deal (owner, 2026-12-03): staff change it in the console ("Change
deal" on its Payments tab), never in a migration.
A deal is a percentage of the school's price (owner, 2026-12-06), turned
into shillings at checkout and rounded down (`private.deal_cut_kes`, and
`cutOf` in `supabase/functions/_shared/emails/deal-words.ts` for the app).
The percentage's range (10% to 50%) is the `school_deals` CHECK (and the
one on `payments.deal_percent`) and `DEAL_PERCENT_MIN`/`DEAL_PERCENT_MAX` in
`app/schemas/billing.ts`; change them together. The default (25%) and the
lowest price (KES 100) live in the school pass's plan limits
(`default_percent`, `min_school_price_kes`, read by `private.deal_percent`
and `private.school_min_price(school)`), mirrored by `DEAL_PERCENT_DEFAULT`
and `SCHOOL_MIN_PRICE_KES` in the same file. A price change never alters a
payment already started, and a school price below a raised floor is refused
at checkout (`price_below_min`) until the school sets a new one. Update the
worked numbers in `supabase/tests/database/school_deals.test.sql`,
`supabase/tests/database/passes.test.sql`, `test/db/deal-cut.test.ts` and
`test/routes/passes.test.ts`,
and the money rules in [payments.md](payments.md#the-money-owner-2026-11-25-and-2026-11-26).

## 7b. Changing a level, a driving task or a sign

The course lives in code (`app/lib/board/curriculum.ts`,
`packages/board-core/src/challenges.ts`, the two signs files in `app/data/`). The
database keeps a copy, the course catalog, so progress is stored per level
and still counts when the course changes (owner, 2026-11-30).

1. Change the code.
2. Run `npm run catalog:build`. It rewrites `supabase/catalog/catalog.json`
   and `app/lib/progress/catalog-revisions.gen.ts`, and writes a migration
   with what changed (`supabase/migrations/<version>_catalog.sql`). Commit
   them all; `app/lib/progress/catalog.test.ts` and
   `scripts/lib/data-migrations.test.ts` fail until you do.
3. What the builder does for you:
   - a level whose task, lesson, slides or lanes changed gets the next
     **revision**; a new title or note does not;
   - a level removed from the code stays in the catalog, **retired** with
     the day it left: its progress is kept, and it no longer counts;
   - a level **renamed or split** keeps its old id in `formerly` (on the
     level, in `curriculum.ts`), which becomes an alias: old progress and old
     links still find it.
4. Supabase's GitHub integration applies the migration on the push to
   `main`; locally, `npm run db:reset`, `npm run db:seed` or
   `supabase migration up` does.

Never delete a level's old id without adding it to `formerly`.

## 8. Adding an email

First ask whether it is a notification: something that happened, which a
person may want in the app, by email or not at all. Then it is a kind in
`supabase/functions/_shared/notification-kinds.ts`, sent by the database's
queue, with a "Stop these emails" link and a switch on the settings page
([../notifications.md](../notifications.md#adding-a-kind)). An email the app
sends itself is for something a person must get whatever their switches
say: an invitation, a hand-over, a bank decision.

1. **Words.** A function in `supabase/functions/_shared/emails/messages.ts`
   that returns the subject, text and HTML through `message()`, with one
   button. The frame is the shared React Email component beside it. Plain
   sentences, no em dashes.
2. **Its kind.** A zod schema for its params and a case in
   `supabase/functions/_shared/emails/outbound.ts` (`OUTBOUND`,
   `renderOutbound`), and the kind in `public.outbound_emails`' check
   (`supabase/schemas/notifications/tables/outbound_emails.sql`). Params
   hold what the email says, never an address: links are built from the
   function's `SITE_URL`.
3. **Queuing.** The database function that makes the change calls
   `private.queue_email(kind, to, params, school, key)` in its own
   transaction (`supabase/schemas/notifications/functions/outbound_emails.sql`).
   Skip it while the school is in set-up, unless it is the hand-over itself.
   The Edge Function `notification-emails` sends it seconds after the
   commit ([../notifications.md](../notifications.md#driverushs-own-emails)).
4. **Tests.** The words in `app/lib/email/messages.test.ts`; that the
   change queues exactly its email in
   `supabase/tests/database/outbound_emails.test.sql`; a route test reads it
   with `queuedEmails` (`test/support/queued-emails.ts`).
5. **Docs.** The emails table in [payments.md](payments.md#emails-applibemail)
   and the list in [../notifications.md](../notifications.md#driverushs-own-emails).

An email never fails the change that sent it.

## 9. Adding a realtime trigger

A dashboard re-reads its loaders when its topic hears that a table changed.

1. Add a trigger to `supabase/schemas/realtime/school_broadcasts.sql` that
   runs `private.broadcast_school_change()`. The table needs a `school_id`
   column; the message carries only the table's name and the operation.
2. A table the console must hear joins the `v_console` list in that function
   (today `payments` and `school_payment_settings`).
3. Update the function's Callers line and its row in the manifest, which
   name every table it serves.
4. Add a case to `supabase/tests/database/realtime_topics.test.sql`: the
   change broadcasts on the school's topic, with no personal data, and only
   the right people hear it.

The listeners are already in place (`app/routes/layouts/school-layout.tsx`,
`app/routes/layouts/console-layout.tsx`, `app/routes/console/school.tsx`,
through `app/lib/realtime/use-live-revalidate.ts`). No row data ever goes in
a message: the page re-reads through row level security.

## 10. Changing the seed

The full demo is `seed/` (`npm run db:seed`); `seed/README.md` lists every
person and school.

- **People and schools** are data: `seed/src/data/people.ts`,
  `seed/src/data/schools.ts`, `seed/src/data/big-schools.ts`,
  `seed/src/data/progress.ts`, `seed/src/data/school-profiles.ts`.
- **A new link state** is a `Story` kind in `seed/src/data/people.ts` and its
  case in `seed/src/steps/learners.ts`, reached through the function a real
  person would call. Only the passing of time is SQL.
- **Branches.** The sponsors that list their branches get the real ones,
  from `LISTED_BRANCHES` in `app/lib/driving-school-branches.ts` (the same
  list the public pages map), through `REAL_BRANCHES` in
  `seed/src/data/school-profiles.ts`. A branch name in
  `seed/src/data/schools.ts` must match a listed one to get its address, pin
  and hours. The fixture's "Nairobi CBD", "Westlands" and "Thika Road" keep
  their names, because the tests use them.
- **A test persona** goes only in `supabase/seeds/local_demo.sql`, and only
  when a test needs it.
- Every email ends in `.test` and every URL is loopback;
  `test/seed/local-only.test.ts` fails otherwise.

After a change:

```bash
npm run seed:typecheck
```

```bash
npm run db:seed -- --yes
```

## 11. Tests for each kind of change

| Change                         | Add or update                                                                                                                                                                          |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A function or table            | the manifest, `security_function_guards.test.sql` or `security_rls_matrix.test.sql`, and a behaviour file such as `school_admins.test.sql` (all in `supabase/tests/database/`)         |
| A data function                | a test beside it in `app/database/` with a mocked client, or `test/db/data-layer.test.ts` through the real API                                                                         |
| A schema                       | `app/schemas/schemas.test.ts`                                                                                                                                                          |
| A dashboard or console action  | `test/routes/school-dashboard.test.ts`, `test/routes/school-profile.test.ts` or `test/routes/console-and-invites.test.ts`, called with real persona cookies (`test/routes/harness.ts`) |
| Who may do it                  | `test/security/school-actions.test.ts` (the wrong person, the wrong school, staff on a school-only intent)                                                                             |
| A new route                    | its loader and action open with a gate; `app/lib/auth/gate-first.test.ts` fails otherwise                                                                                              |
| Money                          | `supabase/tests/database/passes.test.sql`, `supabase/tests/database/ledger.test.sql`, `test/routes/passes.test.ts`, `test/security/money-and-data.test.ts`                             |
| Media and the bucket           | `supabase/tests/database/school_media.test.sql`, `test/db/school-media.test.ts`                                                                                                        |
| A person's journey             | its spec in `e2e/specs/personas/`, with flows in `e2e/support/school-flows.ts`                                                                                                         |
| An email                       | `app/lib/email/messages.test.ts`, `supabase/tests/database/outbound_emails.test.sql`, a route test (`queuedEmails`)                                                                    |
| An audit action                | `supabase/tests/database/audit.test.sql`: one row with the right actor, role and subject, none for a refused change                                                                    |
| A notification kind or route   | `supabase/tests/database/notifications.test.sql` (who hears, who does not), `app/lib/notifications/kinds.test.ts` (the catalogue matches the code)                                     |
| A daily job or the email queue | `supabase/tests/database/notification_jobs.test.sql`; the Edge Function's `supabase/functions/notification-emails/handler.test.ts` (`npm run fn:test`)                                 |
| Who reaches which branch       | `supabase/tests/database/school_scope.test.sql`                                                                                                                                        |

Name what a test makes so the clean-up finds it (`test/support/leftovers.ts`):
schools `route-`, `sec-` or `e2e-` and the like, accounts on `@routes.test`,
`@vitest.test`, `@security.test` or `@e2e.test`.

Before a pull request:

```bash
npm run check
```

```bash
npm run test:db
```

```bash
npm run test:security
```

```bash
npm run test:e2e
```

## 12. Keeping the docs true

```bash
npm run docs:check
```

It runs in `npm run check`, so in the pre-push hook too
(`scripts/docs-check.ts`). For every page under `docs/`, plus
`seed/README.md` and `supabase/schemas/README.md`, it fails when a
backticked repo path no longer exists, a relative link does not resolve, or
the page has an em dash. A path also passes when the same path with
`.example` appended exists, and a path with `*`, `<`, `>` or `{` is a
pattern and is skipped.

The prose is not checked. When you change something, search `docs/` for it,
not just the obvious page: a new function goes in the table in
[../database-access.md](../database-access.md) and in
[reference.md](reference.md), a new word in [glossary.md](glossary.md), a
new page or modal in [console.md](console.md). Write in the present tense,
name the file and the function, and keep each number in one home.
