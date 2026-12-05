# seed

Demo data for the **local** Supabase stack. Built like thinkrush
`packages/db-seed`, with two tiers.

| Tier                   | Command                                     | What you get                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SQL seed (fast)        | `npm run db:reset`                          | Migrations, the reference rows (plans), the course catalog, the notification kinds and `supabase/seeds/local_demo.sql`: the test personas (2 schools, 12 people), the email queue and the database jobs                                                                  |
| Full demo (TypeScript) | `npm run db:seed` (or `npm run db:refresh`) | Everything above, plus your own su, 4 more schools, 41 more learners in every state with progress (past students included), all 6 schools' profiles, liveries (in Storage) and sponsorships, three promotions (live: Faras and Heltz liveries, an ad), and notifications |

The tests use the test personas, and both tiers have them. The pgTAP, db,
route and e2e suites pass after either command.

Every demo account's password is `driverush-local-1`. The emails end in
`.test`: they never reach a real inbox, and code emails land in Mailpit
(http://127.0.0.1:54724).

## Commands

```bash
npm run db:start            # the local stack (ports 54720-54729)
npm run db:sync             # Snaplet reads the database's shape: first time, and after every schema change
npm run db:seed             # wipe and seed (asks first in a terminal)
npm run db:seed -- --yes    # no question
npm run db:refresh          # db:sync, then db:seed
npm run seed:typecheck      # this folder's own typecheck (needs db:sync first)
npm run paystack:subaccounts  # after a seed: real Paystack test-mode subaccounts
```

The seeds give the schools made-up Paystack subaccount codes, which only
the end-to-end stand-in accepts. Local runs Paystack's real test mode
(owner, 2026-12-05), so after a seed or a reset run
`npm run paystack:subaccounts` once (your `sk_test_` keys in `.env`) and
the demo schools take test payments.

`db:seed` starts with Snaplet's `$resetDatabase`. It empties the app's tables
and auth users without re-running migrations, so it takes about 6 seconds,
not the 30 or more of `db:reset`.

## Big schools

`db:seed` also makes schools at the size real chains reach, so the console
and the school dashboard can be tried with long lists
(`src/data/big-schools.ts`):

| School                | Owner              | Branches | Admins                         | Students                                                                    |
| --------------------- | ------------------ | -------- | ------------------------------ | --------------------------------------------------------------------------- |
| Kenya Driving Academy | `owner@kda.test`   | 28       | 42 (18 signed up and accepted) | 500 (160 paid, 340 invited); 100 passes long ended, 200 invites long lapsed |
| Rocky Driving School  | `owner@rocky.test` | 14       | 20 (8 signed up and accepted)  | 250 (80 paid, 170 invited); 40 passes long ended, 80 invites long lapsed    |
| Upendo Driving School | none yet           | 2        | 2 invited                      | none                                                                        |

Most of a big school's history is past (owner, 2026-11-30: learners finish
and fade away): those passes ended and invites lapsed months ago, so the
dashboard shows only the current students and the roster's "Past students"
lists the rest.

Upendo is being set up by DriveRush and not handed over: staff added its
profile text, branches and admins, so the console's guided set-up shows it
half done. Its admins are not emailed until it is handed over. The big
schools have no logo, so they are not public: their owners see "Get your
school ready".

## Your own su

The repo is public, so your address is never committed. Put it in
`.env.local` at the repo root (gitignored):

```bash
SEED_SU_EMAIL=<your email>
SEED_SU_PASSWORD=<a password, optional>
```

`db:seed` creates that account, confirmed, with a password. The fixture's su
(`su@driverush.test`) then grants it `driverush_su` through
`grant_platform_role`. Console roles count on a password or Google session, never on an
emailed code. Without `SEED_SU_PASSWORD` the password is the demo one.

On a hosted project nobody is seeded. Grant the first su by hand (SQL editor:
insert into `public.user_roles`), with a password nobody else uses.

## Who is in it

The command ends by printing this table.

**Test fixture** (`local_demo.sql`, used by the tests; do not change it for
the demo):

| Email                        | Who                                                                |
| ---------------------------- | ------------------------------------------------------------------ |
| `su@driverush.test`          | DriveRush su                                                       |
| `admin@driverush.test`       | DriveRush admin                                                    |
| `owner@heltz.test`           | Heltz owner (Nairobi CBD, Westlands)                               |
| `cbd.admin@heltz.test`       | Heltz admin, Nairobi CBD; Top Gear's admin invite waits for them   |
| `westlands.admin@heltz.test` | Heltz admin, Westlands                                             |
| `owner@topgear.test`         | Top Gear owner (Thika Road)                                        |
| `amina@learner.test`         | active at Heltz Nairobi CBD, paid KES 700 through Heltz (progress) |
| `brian@learner.test`         | invited by Heltz, Westlands (joins by paying; progress)            |
| `chebet@learner.test`        | added by Heltz and Top Gear: chooses                               |
| `dan@learner.test`           | own pass, no school                                                |
| `esther@learner.test`        | free account                                                       |
| `fatma@learner.test`         | joined Top Gear by herself with its code (no invite): KES 600      |

Every owner and admin in the fixture has accepted their invite
(`private.accept_member_invites`): signing up joins nothing.

**Demo schools** (`src/data/schools.ts`, made through the real RPCs):

| School                     | Owner                                     | Branches                                                              | Admins                                                                                                                                                   |
| -------------------------- | ----------------------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blixen Auto Driving School | `owner@blixen.test`                       | Karen, Kilimani, Yaya (its real branches)                             | `west.admin@blixen.test` (Kilimani; hears the whole school); `south.admin@blixen.test` (Karen and Yaya)                                                  |
| AA Driving School          | `owner@aa.test` (invited, then signed up) | Hurlingham, Mombasa, Nakuru (demo: AA names no driving branches)      | `mombasa.admin@aa.test`; `nakuru.admin@aa.test`; `wanjiru@schools.test` (Hurlingham, and Petanns' head office); `new.admin@aa.test` (invite, no account) |
| Petanns Driving School     | `owner@petanns.test`                      | Head office (the one branch its site lists)                           | `office.admin@petanns.test`; `wanjiru@schools.test`                                                                                                      |
| Stega Driving School       | `owner@stega.test`                        | Nairobi CBD, Jevanjee, Embakasi, Savannah, Kayole (its real branches) | `wanjiru@schools.test` (invited, not answered: a third school); `nakuru.admin@aa.test` (said no: Stega's Team page shows "Declined")                     |

Owners and admins are invited and accept, as people do (owner,
2026-11-30). An admin's branch is their default; they work in every branch.

Every school takes passes: the fixture's `HELTZ` (KES 700) and `TOPGEAR`
(KES 600), and the demo schools' `BLIXEN`, `AADS`, `PETANNS` and `STEGA` (KES 700),
each with a made-up Paystack subaccount code.

**Demo learners** (`src/data/people.ts`, `<first name>@learner.test`). Each
one shows a link state:

| State                                      | Learners                                                     |
| ------------------------------------------ | ------------------------------------------------------------ |
| paid, signed up after the invite           | cynthia, david, joy, lilian, samuel, victor, winnie          |
| joined by themselves (the school's code)   | abel, dorcas (Blixen), beatrice, elijah (AA), lucy (Petanns) |
| past students (pass ended months ago)      | fiona (Blixen), gideon (AA), hellen (Petanns)                |
| invite lapsed months ago (past)            | josphat (AA)                                                 |
| paid through the school                    | achieng (Blixen), moses (AA)                                 |
| paid, had an account first                 | baraka, kevin, nafula, tabitha                               |
| invited, no account yet                    | faith (Blixen), ruth (AA)                                    |
| invite cancelled by the school             | queen                                                        |
| two invites, paid neither yet              | zawadi (Blixen / AA), brenda (Petanns / AA)                  |
| paid two schools (two passes, two tracks)  | collins (AA Nakuru, then Petanns' head office)               |
| paid, said no to a second school privately | diana (Blixen Yaya; AA sees the invite waiting)              |
| released by the school (keeps the pass)    | omar                                                         |
| moved to another branch                    | halima (Blixen Kilimani, then Yaya)                          |
| school pass ended (view only)              | george, yusuf                                                |
| paid the school twice (renewed)            | purity                                                       |
| own pass, then invited by a school         | ian                                                          |
| own pass, no school (sponsor cars)         | edwin, grace                                                 |
| free account (rotating sponsors)           | hassan, irene, kelvin, mercy                                 |

Notifications (`src/steps/notifications.ts`) mostly make themselves: every
step goes through the functions people use, so the audit trail and the
bells fill as it goes. The step then runs the daily job once, gives
`west.admin@blixen.test` the whole of Blixen (scope `all`) and
`owner@aa.test` joins in the app only (no email), and marks everything read
for `owner@blixen.test`. Emails the switches allow wait in the queue; the
local minute job sends them to Mailpit.

Progress (`src/data/progress.ts`) is worked out from each learner's position
in the list. It covers board levels done (real levels from the course list),
streaks (some lapsed), the NTSA test card (booked, passed or failed) and
today's drive. David, Nafula, Brenda and Kelvin have none, so the dashboards
show empty rows too. Every run gives the same people and the same numbers.

## How it works

`seed.ts` runs these steps in order:

1. **Guard** (`src/guard.ts`). The addresses must be loopback, and
   `private.is_local_stack()` must be true (the CLI's default JWT secret).
   Otherwise nothing is written. The URLs are fixed in `seed.config.ts` and
   `src/local.ts`, so no environment variable can point the seed at a hosted
   project. The keys come from `supabase status`.
2. **Reset** (`src/steps/reset.ts`). Snaplet `$resetDatabase`, then the
   reference-rows migrations (`supabase/migrations/*_reference_*.sql`) run
   again, and the course catalog and the notification kinds
   (`supabase/seeds/catalog.sql`, `supabase/seeds/notification_kinds.sql`)
   are loaded again, before anything tells anyone. The migration stays the
   one source for the plans.
3. **Fixture** (`src/steps/fixture.ts`) re-runs `local_demo.sql` (it also
   sets up the email queue, the jobs and their local Vault secrets).
4. **Your su** (`src/steps/owner-su.ts`).
5. **Schools** (`src/steps/schools.ts`). The su creates each school, the
   owner accepts it, then adds its branches and invites its admins, who
   accept, decline or leave it waiting. Every call is signed in as that
   person, so the functions' own guards run.
6. **Profiles, liveries, sponsorships** (`src/steps/media.ts`), before
   the learners: a school sells passes only once it is public.
   - First it removes the last run's folders from the `school-media` bucket:
     a reset gives every school a new id.
   - Then, for each of the six schools:
     - It uploads `fixtures/liveries/<slug>/` (`src/media.ts`: content-named
       paths, one-year cache, files already stored are skipped; no roof
       board when the folder has no `topboard.webp`) as a draft livery, and
       the su publishes it.
     - The owner fills in the profile and branch details, and the logos go
       in through `school_set_logo`.
     - The su starts a sponsorship.
   - Profiles use only what the schools publish (`src/data/school-profiles.ts`).
     The sponsors that list their branches get those real branches, with
     addresses, pins, phones and hours from their own sites
     (`app/lib/driving-school-branches.ts`, the same list their public pages
     map): Heltz's 13 (its fixture "Nairobi CBD" and "Westlands" are two of
     them), Top Gear's 26 (its "Thika Road" is the Roasters branch), Blixen's
     3, Petanns' head office and Stega's 5. AA names no driving branches, so
     its branches say "demo branch" and their phones are made up.
7. **Learners** (`src/steps/learners.ts`). The branch admin (or the owner)
   invites each learner, then the learner signs up, says no thanks, or pays
   the school's pass to join (owner, 2026-11-30), as they would from `/pass`;
   the payment is settled as the webhook does. A few pay with the school's
   code and no invite. Accounts come from the auth admin API. Only the
   passing of time is SQL: a pass that ran out, or a past student's, is
   back-dated, and an old invite is made to have lapsed.
8. **Progress** (`src/steps/progress.ts`) writes rows in the app's
   `{ json: ... }` shape: every store on the learner's own track, the board
   also on each school track. Practice events follow
   (`src/steps/events.ts`).
9. **Big schools** (`src/steps/big-schools.ts`), most of their history
   past, and Upendo in set-up.
10. **History** (`src/steps/history.ts`, `src/data/history.ts`): six
    months of the past for the value dashboards (owner, 2026-12-03). About
    120 learners who joined the six fixture and demo schools over 180 days
    (invited, with a class, or by the school's code; more of them lately),
    36 who bought DriveRush's own pass (a third through a friend's invite
    link) and 44 free learners of the last 90 days who practised, met
    offers (`offer_shown`) and sometimes opened Paystack's checkout and
    left. Each payment is written as Paystack settled it on its day, so its
    books post that day; practice goes through the phone's insert at the
    time it happened. The big schools' current students are spread over
    the last eight weeks. Emails end in `@history.test`.
11. **Notifications** (`src/steps/notifications.ts`): the daily job,
    preferences, some read.
12. **The books:** revenue earned to today, as the nightly job would.

Snaplet is used only for the reset. Nothing is generated at random, and
Copycat is not used.

## Adding to it

- **A person or school**: add an entry to `src/data/people.ts` or
  `src/data/schools.ts`. For a new link state, add a `Story` kind and its case
  in `src/steps/learners.ts`, reached through the RPC a person would use.
- **A new table**: run `npm run db:sync` after the migration. If the table
  holds reference rows every database needs, put them in a
  `*_reference_*.sql` migration (idempotent, `on conflict do nothing`); the
  reset step re-runs it. Demo rows go in a step here.
- **A test persona**: only in `supabase/seeds/local_demo.sql`, and only when a
  test needs it.
- **A school's look**: its art in `fixtures/liveries/<slug>/` (made as
  `docs/schools/livery-generation.md` says; a roof board is optional).
  `npm run livery:publish <slug>` sends one school without reseeding. The
  seed uploads the folder's board pictures (`stills/`) as they are; new
  ones are taken in the console (Board pictures) or by
  `scripts/school-stills.mjs`.
- Every email ends in `.test`, and every URL is loopback.
  `test/seed/local-only.test.ts` fails otherwise.

## Promotions

Exclusive liveries and paid ads (`docs/schools/promotions.md`) have three
fixtures in `fixtures/promos/<slug>/`, each a `promo.json` (title, kind,
advertiser, colours, weight, the deal, pictures by slot, places) and its
pictures. Faras is a real premium client (owner, 2026-12-04); the other two
are fictional:

| Fixture           | What                                                                                                                                                                                                                                                                                                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `faras`           | Faras, the ride-hailing company (a company advertiser, not a school): its exclusive livery on the saloon, hatchback, SUV and pickup (`wrap` and `wraps`), its logo, and no roof board, since their cars have none. Drawn by `npm run build:sponsors faras` (`scripts/sponsor-art/faras/`, a `"promo": true` brand file, so it writes here). Its contact and deal are placeholders. |
| `heltz-exclusive` | An exclusive livery for the seeded school heltz (a school advertiser), reusing its livery fixture's saloon wrap and roof board (`fixtures/liveries/heltz/`), so nothing is copied.                                                                                                                                                                                                 |
| `savanna-tyres`   | "Savanna Tyres", a made-up company's ad: a 1536 x 512 billboard, a shop board, a logo, a roof board and a classroom banner, drawn by `src/promo-art.ts` (`npx tsx seed/src/promo-art.ts`), shown in every place: the billboard, the shop board, the board's roof boards, the classroom banner and the lesson card.                                                                 |

After `npm run db:reset` there are none; publish them as the demo su:

```bash
npm run promo:publish faras -- --live
npm run promo:publish heltz-exclusive -- --live
npm run promo:publish savanna-tyres -- --live
```

`promo:publish` (`promo-publish.ts`, the work in `src/promos.ts`) signs in
as `su@driverush.test`, makes or finds the advertiser, makes or updates the
promotion by slug (switched off), uploads its pictures content-addressed to
promo-media (files already there are skipped), writes its media and places,
and with `--live` switches it on (the database's 5-livery cap decides).
`--hosted` works as for `livery:publish` (`src/staff-session.ts`). The full
demo (`db:seed`) publishes every fixture, switched on, and removes the promo-media
folders of promotions a reset left behind.

## Staging

`npm run seed:staging` (`seed/staging.ts`) gives the hosted **staging**
project a small set of people and schools to try the app end to end. It is
a separate script from the demo seed: no Snaplet, no reset, nothing deleted.
It writes through the app's own functions, signed in as each person, and
sends no email itself. It loads the notification kinds first, and each
owner and admin accepts their invite as a person would. What those steps
tell people (an admin who joined, say) is a notification like any other,
so the database's queue may email it to the personas' addresses.

Every staging account is onboarded (owner, 2026-12-04: accounts are
required): a name, the username `stg_<who>` and a public profile, so it lands
straight in the app.

- DriveRush su and admin.
- **Staging Driving School:** handed over and public (Heltz's livery and
  logos from `seed/fixtures/liveries/heltz/`, published by the su as
  `npm run livery:publish` does; profile, two branches), with a branch admin and learners invited with an account (they
  join by paying with a Paystack test card once the school's test bank is
  live), one invited with no account, and one invited by two schools.
- **Staging Second School:** handed over, one branch, in Top Gear's livery
  (`seed/fixtures/liveries/topgear/`). Its owner is also an
  admin at the Staging Driving School (one person, two schools: the
  switcher), and it has invited the first school's branch admin, whose
  answer waits.
- **Staging Setup School:** being set up, no owner, an admin held.

There is no bank and there are no payments. To try money, send a Paystack
**test** bank as the owner, approve it as staff in the console, and pay
with Paystack's test cards.

**One-time setup on the staging project.** In its SQL editor:

```sql
alter database postgres set app.environment = 'staging';
```

The script refuses any database without that setting, so it cannot run on
production by a mixed-up URL.

**Settings,** in `.env.staging` (ignored by git) or the shell:

| Setting                    | What                                                                                                                                                                                                           |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STAGING_SUPABASE_URL`     | the staging project's API URL                                                                                                                                                                                  |
| `STAGING_PUBLISHABLE_KEY`  | its publishable (anon) key                                                                                                                                                                                     |
| `STAGING_SERVICE_ROLE_KEY` | its service role key                                                                                                                                                                                           |
| `STAGING_DB_URL`           | its Postgres connection string                                                                                                                                                                                 |
| `STAGING_SEED_PASSWORD`    | every staging persona's password: not the demo password, since the repo is public and staging is on the internet                                                                                               |
| `STAGING_EMAIL`            | optional: `you@example.test` makes the personas `you+staging-owner@example.test` and so on, so invites and resets reach your inbox. Without it they are `@staging.driverush.test`, where nothing is delivered. |

Run it again at any time: what is there already is left as it is.
`npm run seed:staging -- --remove` takes out its schools (with their files
and books) and its people. `--local` runs it on the local CLI stack instead,
to try it out.

## Production

Seeds never reach production. `supabase db push` runs no seeds, so never
pass `--include-seed`. `local_demo.sql` does nothing unless
`is_local_stack()` is true, this folder's demo seed only knows `127.0.0.1`,
and the staging seed only runs where `app.environment` is `staging`.

## Troubleshooting

- **`The local Supabase stack is not running`**: run `npm run db:start`.
- **Snaplet complains that the client is out of date, or a column is
  unknown**: the schema changed, so run `npm run db:sync` (or
  `npm run db:refresh`).
- **`<rpc>: forbidden`**: a step called a function as someone who may not, for
  example an admin acting on another admin's branch. Act as the owner, as the
  move step does.
