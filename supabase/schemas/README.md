# supabase/schemas

The declarative source of truth for the database, copied from the
thinkrush-monorepo pattern. Every `.sql` file here is listed, in load order, in
`supabase/config.toml` `[db.migrations] schema_paths`; that list is all
the declarative diff (`supabase db schema declarative sync`) reads.

## The workflow

The baseline migration (`20261124080000_baseline.sql`) is live on the one
Supabase project (owner, 2026-12-08): it is never rebuilt
(`npm run db:baseline` refuses), and a migration already on `main` is never
edited. Every change is a new migration:

1. Edit the files here (never the database by hand).
2. `npm run db:diff -- <name>` (`scripts/db-diff.ts`): a new migration for
   tables and columns. Since the Supabase CLI 3, `supabase db diff` no
   longer reads this folder, so the script runs the declarative sync
   without applying it, and takes out what it writes about data: the
   pg_cron jobs and the pgmq queues (`private.setup_jobs()` makes them;
   their removal would stop every job live). A change needing a new enum
   value comes as several files, the value alone first. Read every file
   (the sync writes function bodies, grants and comments too; copy in by
   hand anything it misses, such as a CHECK change, under a
   `-- ── supabase/schemas/<path>` header), and add any data a change needs
   (a backfill) at the end.
3. `npm run db:reset`, `npm run db:gen-types`, `npm run db:sync` (the seed).
4. `npm run test:db` (pgTAP, then the Vitest database suite) and
   `npm run db:diff:check` (must report no changes).

The pre-push hook (`scripts/prepush.ts`) runs the same checks and stops a
push with an edited migration or a schema change without one. On the push
to `main`, Supabase's GitHub integration applies the new migration
([deploying](../../docs/deploying.md)).

## Layout

- One folder per domain (`profiles/`, `schools/`, `students/`, `billing/`,
  `progress/`, `ledger/`, `audit/`, `notifications/`, `promos/`, `realtime/`), each
  with `enums/ tables/ functions/ triggers/ rls/` as needed.
- `_private/` creates schema `private` and the helpers everything else uses.
  Listed first.
- `_grants/` holds the only client grants. Listed last, followed only by
  `storage/` (bucket rows: `db diff` does not read the storage schema, so
  they are idempotent inserts here, copied into the migration by hand).
- Order in `schema_paths`: extensions and `private`, every enum and table, then
  functions, triggers and policies, then grants. A `language sql` function is
  checked against the tables it reads when it is created, so tables come first.
- Reference rows every database needs (the plans) are a migration, not a seed:
  `*_reference_*.sql`, idempotent, so the full seed can re-run it after its
  reset. `seeds/local_demo.sql` is the test personas and refuses to run
  anywhere but a CLI stack (`private.is_local_stack()`).
- Content from the code is data too, and a migration like the reference
  rows (owner, 2026-12-09): `npm run catalog:build` writes
  `migrations/<version>_catalog.sql` (through `private.catalog_sync`, only
  the rows that changed) and `npm run notifications:build`
  `migrations/<version>_notification_kinds.sql` (through
  `private.notification_kinds_sync`) whenever they change
  (`scripts/lib/data-migrations.ts`). The full seed runs them again after
  its reset.
- Queues, pg_cron jobs and Vault secrets are data as well, never schema:
  `private.setup_jobs()` and `private.set_job_secret()`
  (`notifications/functions/notification_jobs.sql`) make them, run by
  `seeds/local_demo.sql` locally and `npm run setup:production` live, so
  `db diff` never sees them. The full demo is the
  Snaplet seed in `seed/` (`npm run db:seed`, `seed/README.md`); run
  `npm run db:sync` after a schema change so it sees the new shape.

## Who can call a function

Each function opens with a header directly above `create or replace function`:

```sql
-- Adds a learner's email to a branch and returns the link id.
--
-- Access:  authenticated (school owner or admin, never DriveRush staff)
-- Guard:   admin (private.can_manage_branch: the school's owner or any admin)
-- Callers: school dashboard (session)
```

- **Access**: `anon`, `authenticated (who)`, `service_role`, `trigger` or
  `auth_hook`.
- **Guard**: `none` (the grant is the gate), `public` (answers only for the
  caller), `self`, `school`, `admin` or `su`, with the check in brackets.
- **Callers**: where it is called from.

Rules:

1. `set search_path = ''`, every reference schema-qualified, and a one-line
   `comment on function`. pgTAP fails without them.
2. An owner-rights (`security definer`) function a client calls lives in
   `private`, with a `security invoker` wrapper of the same name in `public`
   (Supabase lints 0028 and 0029). Both get a header, a manifest row and a
   grant.
3. The owner-rights body checks the caller and raises SQLSTATE `42501`
   (`forbidden`) when it refuses. Business rules raise `P0001` with a short
   token (`admin_limit`, `not_pending`, `school_inactive`, ...); a missing row
   raises `P0002` (`not_found`).
4. Add its row to `tests.function_access` in
   `supabase/tests/database/000_security_manifest.test.sql`, and a refusal
   probe to `security_function_guards.test.sql` (the file fails on a guarded
   function without one).
5. Grant it in `_grants/function_privileges.sql`. A file's own trailer only
   revokes from `public` and grants to `service_role`.
6. A function that changes a school records it: `private.audit(...)` after
   the change, in the same transaction, with ids and from/to values only in
   `detail` (`audit/functions/audit.sql`; the guide is `docs/audit.md`).
   That row also makes the notifications (`private.route_audit_event`).

A new function starts closed: default privileges give it to `postgres` and
`service_role` only.

## Who can read and write a table

Each table's `rls/` file opens with an access block:

```sql
-- ===================================================
-- ACCESS: public.school_student_links
-- ===================================================
-- Reads:  ...
-- Writes: No client: school_add_student, ...
-- Grants: anon: none; authenticated: SELECT
```

1. Row level security on, one policy per client read, named
   `"<table>: <what>"`, calling helpers as `(select private.is_staff())`.
2. A policy that needs to ask about school membership calls a `private`
   owner-rights helper (`is_school_member`, `can_see_branch`, ...), never the
   membership table directly (that would recurse through its own policy).
   On a table that grows, ask once per query, not once per row:
   `school_id in (select private.my_school_ids())` (or
   `private.my_owned_school_ids()` for the owner alone).
3. Add the table to `tests.table_access` and each policy to
   `tests.policy_access`; grant in `_grants/table_privileges.sql`.
4. Clients write directly only a learner's own profile name and avatar,
   their own `learner_progress`, and (DriveRush staff only) the content of
   `school_liveries`, the promotions (`advertisers`, `promos`,
   `promo_placements`, whose rules and audit are triggers) and the
   `school-media` and `promo-media` buckets. Everything else goes through a
   function.
5. A CHECK runs its function as the writer: a table a client writes needs
   its CHECK helpers granted to that role (`_grants/`, section 3c).
6. Public data is public by row and by column: a policy for `anon` picks the
   rows, a column grant leaves out who made or edited them.

## Roles in one paragraph

Platform roles (`user_roles`, `app_role`): `driverush_su`, `driverush_admin`,
`user`. They count only on a password or Google session (`private.is_staff`, `is_su`,
and the `user_role` claim from `custom_access_token_hook`). School roles
(`school_members`, `school_role`): one `owner` per school, invited by
DriveRush staff, and up to 50 `admin`s invited by the owner; each joins only
by accepting (owner, 2026-11-30). An admin works in every branch of their
school; their branches in `school_member_branches` are only a default.
Learners are tied to a school through `school_student_links`: invited, then
enrolled by paying its pass. The full matrix
is `docs/database-access.md`.

## The dashboard's advisors

Supabase's Security and Performance advisors (the warnings in the
dashboard) must stay empty at WARN and above: `npm run db:advisors` runs them
on the local stack and fail on any warning. `npm run db:lint` type-checks
every function body. `supabase/tests/database/security_advisors.test.sql`
holds the schema to the same rules, so a change fails pgTAP first:

- every foreign key has a covering index;
- every table with row level security has a policy (a table no client may
  touch gets an explicit `"<table>: clients no access"` policy, `using
(false) with check (false)`);
- one permissive policy per table, role and command (split by role, or fold
  the conditions into one `using`);
- `auth.uid()` / `auth.jwt()` in a policy are wrapped in a `SELECT`.

`unused_index` (INFO) counts index scans since the statistics were reset, so
on a fresh or local database every index shows as unused until queries use
it. It is not a warning; drop an index only if production traffic never uses
it.

Hosted-only advisors to settle when the project is created: leaked password
protection (Auth > Passwords) and the MFA options.
