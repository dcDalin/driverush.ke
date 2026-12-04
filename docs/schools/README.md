# The schools platform documentation

The schools platform lets Kenyan driving schools use DriveRush with their own
learners: DriveRush staff set a school up and hand it over, its owner and
branch admins (each joined on their own yes) invite learners, learners join
by paying the school's pass (its own price, through a Paystack split) and
practise in the school's colours, each pass with its own progress. Every
change is recorded, and the people it concerns are told. Everything lives in the one Supabase database (`supabase/schemas/`)
and the one React Router app (`app/`).

## Pick your doc

| If you want to...                                                       | Read                                         | Audience            |
| ----------------------------------------------------------------------- | -------------------------------------------- | ------------------- |
| Understand what the platform does and why                               | [overview.md](overview.md)                   | Everyone            |
| Use the staff console or a school's dashboard                           | [console.md](console.md)                     | Staff, owners       |
| Follow one school from creation to a learner's payment through the code | [how-it-works.md](how-it-works.md)           | Developers          |
| Look up a role, status, table, function, route, email or env var        | [reference.md](reference.md)                 | Developers          |
| Understand prices, passes, banks, the split and the books               | [payments.md](payments.md)                   | Developers, staff   |
| Understand profiles, liveries, pictures, maps and storage               | [media.md](media.md)                         | Developers, staff   |
| Make a partner's livery locally and send it to the hosted project       | [livery-generation.md](livery-generation.md) | Developers, staff   |
| Run exclusive liveries and paid ads (promotions)                        | [promotions.md](promotions.md)               | Developers, staff   |
| See who did what in a school, and who may read it                       | [../audit.md](../audit.md)                   | Developers, staff   |
| Understand the bell, the emails and each person's switches              | [../notifications.md](../notifications.md)   | Developers, staff   |
| Run it locally, take it live, or fix it                                 | [operations.md](operations.md)               | Developers, on call |
| Change the schema, add a field, an action, an email or a school         | [changing-things.md](changing-things.md)     | Developers          |
| Look up a word                                                          | [glossary.md](glossary.md)                   | Everyone            |

## Reading order for a new developer

1. [overview.md](overview.md): the what and why.
2. Run it: [operations.md](operations.md) sets up the local stack and the full
   demo seed. Sign in as a seeded owner and as staff, and click around.
3. [console.md](console.md): what each page does.
4. [how-it-works.md](how-it-works.md): the story, with the files open beside
   it.
5. [payments.md](payments.md) and [media.md](media.md): the two big
   subsystems.
6. Keep [reference.md](reference.md) and [changing-things.md](changing-things.md)
   for when you need them. The app-wide guides,
   [../database-access.md](../database-access.md) and
   [../forms-and-data.md](../forms-and-data.md), explain the patterns every
   page uses.

## Where the code lives

| Area                                  | Path                                                                                                                                                |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tables, functions, row level security | `supabase/schemas/` (`schools/`, `students/`, `profiles/`, `billing/`, `ledger/`, `audit/`, `notifications/`, `realtime/`, `storage/`, `_private/`) |
| Grants and the security manifest      | `supabase/schemas/_grants/`, `supabase/tests/database/000_security_manifest.test.sql`                                                               |
| Database tests (pgTAP)                | `supabase/tests/database/`                                                                                                                          |
| Typed data layer                      | `app/database/` (`schools/`, `console/`, `billing/`, `ledger/`, `learner/`, `storage/`)                                                             |
| Form and action schemas               | `app/schemas/`                                                                                                                                      |
| School dashboard pages                | `app/routes/layouts/school-layout.tsx`, `app/routes/school/`                                                                                        |
| Staff console pages                   | `app/routes/layouts/console-layout.tsx`, `app/routes/console/`                                                                                      |
| Loaders, actions and nav              | `app/lib/school/`, `app/lib/console/`                                                                                                               |
| Components                            | `app/components/school/`, `app/components/console/`, `app/components/list/`                                                                         |
| Learner pages                         | `app/routes/account-schools.tsx`, `app/routes/pass.tsx`, `app/routes/pass-done.tsx`, `app/components/account/my-passes.tsx`                         |
| Payments and emails                   | `app/lib/payments/`, `app/lib/email/`                                                                                                               |
| Notifications and their emails        | `app/lib/notifications/`, `app/components/notifications/`, `supabase/functions/` (the Edge Function and shared code)                                |
| Public school pages and branch data   | `app/routes/driving-school.tsx`, `app/lib/driving-school-pages.ts`, `app/lib/driving-school-branches.ts`                                            |
| Board catalog (liveries on the board) | `app/lib/board/school-catalog.ts`, `app/lib/board/school-catalog.server.ts`                                                                         |
| Livery art and publishing             | `scripts/sponsor-art/`, `scripts/build-sponsor-art.mjs`, `seed/fixtures/liveries/`                                                                  |
| Full demo seed                        | `seed/` (see `seed/README.md`)                                                                                                                      |
| Route and database tests              | `test/routes/`, `test/db/`, `test/security/`                                                                                                        |
| End-to-end tests (one per person)     | `e2e/specs/personas/`                                                                                                                               |
