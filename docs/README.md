# DriveRush documentation

DriveRush (driverush.ke) is a trainer for the Kenyan driving test, free to
start with an account: the Model Town Board on a 3D table, the road signs,
and the NTSA test, for cheap phones. Driving schools use it with their own learners through the schools
platform. The repository [README](../README.md) and `CLAUDE.md` cover setup
and the house rules for code.

## Where to start

| You are...                              | Read, in order                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Product, staff or a school's owner      | [business-model.md](business-model.md), [schools/overview.md](schools/overview.md), then [schools/console.md](schools/console.md)             |
| A developer new to the repo             | [database-access.md](database-access.md), [forms-and-data.md](forms-and-data.md), [ui.md](ui.md), then [schools/README.md](schools/README.md) |
| Working on schools, payments or media   | [schools/README.md](schools/README.md)                                                                                                        |
| On call, or something looks broken      | [schools/operations.md](schools/operations.md)                                                                                                |
| Deploying, or adding a setting          | [deploying.md](deploying.md), [launch-checklist.md](launch-checklist.md), then [schools/operations.md](schools/operations.md#3-going-live)    |
| Adding events or reading the numbers    | [analytics.md](analytics.md)                                                                                                                  |
| Learner progress, offline, Insights     | [progress.md](progress.md)                                                                                                                    |
| Writing or adding a theory lesson       | [lessons.md](lessons.md)                                                                                                                      |
| Writing a board lesson                  | [lessons.md](lessons.md#the-board-courses-lessons-owner-2026-12-04)                                                                           |
| Building anything in 3D                 | [3d.md](3d.md)                                                                                                                                |
| Changing the home page                  | [home.md](home.md)                                                                                                                            |
| Testing, or watching a journey          | [testing.md](testing.md)                                                                                                                      |
| Who did what in a school                | [audit.md](audit.md)                                                                                                                          |
| The bell, notification emails, settings | [notifications.md](notifications.md)                                                                                                          |
| Adding a school's art, a car or a sound | [asset-rights.md](asset-rights.md), then [schools/media.md](schools/media.md)                                                                 |
| Exclusive liveries and paid ads         | [schools/promotions.md](schools/promotions.md)                                                                                                |
| Planning or building live classes       | [live/README.md](live/README.md)                                                                                                              |
| Making a school's or partner's livery   | [schools/livery-generation.md](schools/livery-generation.md)                                                                                  |
| Points and the leaderboards             | [leaderboards.md](leaderboards.md)                                                                                                            |
| The streak, its sheet, the `/go` links  | [streaks.md](streaks.md)                                                                                                                      |
| Sign-in, onboarding, usernames, privacy | [accounts.md](accounts.md)                                                                                                                    |
| Learner invites and their free days     | [invites.md](invites.md)                                                                                                                      |
| Writing or updating a guide for schools | [help-centre.md](help-centre.md)                                                                                                              |

## What is documented

| Doc                                            | Kind      | What it covers                                                                                  |
| ---------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------- |
| [schools/](schools/README.md)                  | Folder    | The schools platform: accounts, schools, students, dashboards, payments, media                  |
| [live/](live/README.md)                        | Folder    | Live classes at live.driverush.ke (a hello world live; the rest a plan): status, stack, roadmap |
| [database-access.md](database-access.md)       | Patterns  | How the app reads and writes Supabase: clients, the typed data layer, results                   |
| [forms-and-data.md](forms-and-data.md)         | Patterns  | Loaders, actions, fetchers, zod forms on remix-hook-form, inline actions, toasts                |
| [ui.md](ui.md)                                 | Patterns  | shadcn components in the house look, the few kept custom, icons and colour tokens               |
| [business-model.md](business-model.md)         | Guide     | Who pays, the split, passes and tracks, the journeys, every edge case, decisions                |
| [deploying.md](deploying.md)                   | Setup     | How a push to `main` goes live (no staging, no CI), the pre-push hook, where settings come from |
| [launch-checklist.md](launch-checklist.md)     | Setup     | Putting driverush.ke live the first time, ticked off one by one                                 |
| [analytics.md](analytics.md)                   | Reference | PostHog and Google Analytics: events, properties, dashboards                                    |
| [progress.md](progress.md)                     | Guide     | Practice events, the outbox and offline, merging phones, what schools and staff read            |
| [accounts.md](accounts.md)                     | Guide     | The sign-in wall, the account pages, emails, onboarding, usernames, who sees a name             |
| [leaderboards.md](leaderboards.md)             | Guide     | Points, the weekly and all-time boards, who is listed, names, privacy, the tests                |
| [streaks.md](streaks.md)                       | Guide     | The streak and its freezes, the chip and sheet, where a nudge's button lands (`/go`)            |
| [invites.md](invites.md)                       | Guide     | Learner invite links, who counts as invited, the 7 free days, refunds, nudges, the tests        |
| [lessons.md](lessons.md)                       | Guide     | Theory lessons: the MDX files, the blocks, the rules, the preview, adding a block               |
| [3d.md](3d.md)                                 | Patterns  | 3D on React Three Fiber, drei and Rapier: the rules, offline, normal phones, tests              |
| [home.md](home.md)                             | Guide     | The home page: a first visit's one question and button, a learner's Continue, why               |
| [audit.md](audit.md)                           | Guide     | A school's audit trail: what is recorded, who reads it, how to add an action                    |
| [notifications.md](notifications.md)           | Guide     | Kinds, routing, preferences and scopes, the bell, the email pipeline, the stop link             |
| [testing.md](testing.md)                       | Guide     | Who is tested end to end, the matrix, and watching a test live (teaching mode)                  |
| [schools/promotions.md](schools/promotions.md) | Guide     | Exclusive liveries (5 live at most) and paid ads: tables, rules, `active_promos()`, console     |
| [help-centre.md](help-centre.md)               | Guide     | `/help`, the public guides for schools: the files, writing a guide, keeping it true             |
| [asset-rights.md](asset-rights.md)             | Record    | Where every picture, model, sound and school's art comes from, and on what terms                |

The database's own rules (how a schema file is laid out, grants, tests) are in
`supabase/schemas/README.md`; the demo seed is described in `seed/README.md`.

## Commands

Every `npm run` script, by what you are doing. Run them from the repository
root: the workspace's own run every app and package through Turborepo, and
the rest are the web app's, handed to `@workspace/web`
([live/monorepo.md](live/monorepo.md#how-it-fits-together)).

### Running the app

| Command              | What it does                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`        | Both apps, reloading as you edit: driverush.ke on http://localhost:5730 (`npm run dev:web`), the live app on 5770 (`npm run dev:live`)       |
| `npm run build`      | The production build (prerenders the public pages; sends source maps to PostHog when `POSTHOG_CLI_API_KEY` is set, then deletes them)        |
| `npm run start`      | Serves the production build (`PORT` to choose the port)                                                                                      |
| `npm run cold-start` | What one cold start of the built server costs, in modules and CPU (`:budget` fails over the limit; [deploying.md](deploying.md#cold-starts)) |

### Going live

| Command                      | What it does                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `npm run setup:production`   | Fills Netlify's settings and the live Supabase side (Realtime, the project secrets, jobs); Auth comes from git |
| `npm run make-su -- <email>` | Makes the first su on the live project                                                                         |

### The local database

| Command                                               | What it does                                                                                                                                              |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:start` / `npm run db:stop`                | Starts or stops the local Supabase stack (ports 54720-54729; emails land in Mailpit at http://127.0.0.1:54724)                                            |
| `npm run db:reset`                                    | Rebuilds the database from the migrations, the course catalog and the test personas (`supabase/seeds/local_demo.sql`; every password `driverush-local-1`) |
| `npm run db:seed`                                     | The full demo on top: six schools, about 45 learners in every state, with practice (`seed/README.md`)                                                     |
| `npm run db:refresh`                                  | `db:sync` then `db:seed`                                                                                                                                  |
| `npm run db:sync`                                     | Lets the seed read the current schema (after a schema change)                                                                                             |
| `npm run db:baseline`                                 | Refuses: the baseline migration is live and never rebuilt; every change is `npm run db:diff -- <name>`                                                    |
| `npm run db:gen-types`                                | Regenerates `app/database/types/database.ts` from the local database                                                                                      |
| `npm run db:types:check`                              | Fails if those types are out of date                                                                                                                      |
| `npm run db:diff -- <name>` / `npm run db:diff:check` | Writes a migration from the schema files / fails if one is needed                                                                                         |
| `npm run db:migration:new -- <name>`                  | An empty migration                                                                                                                                        |
| `npm run db:advisors`                                 | Supabase's security and performance advisors (must stay clean)                                                                                            |
| `npm run db:lint`                                     | Type-checks the database functions' bodies                                                                                                                |
| `npm run seed:typecheck`                              | Type-checks the seed                                                                                                                                      |

### Checking and tests

| Command                                                       | What it does                                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                                               | Everything quick: types, lint, formatting, docs, unit tests                                                            |
| `npm run prepush`                                             | What the pre-push hook runs: migrations append-only, `check`, `db:diff:check`, `test:db`, `test:security`, `e2e:smoke` |
| `npm run e2e:smoke`                                           | The journeys tagged `@smoke` (in the pre-push hook)                                                                    |
| `npm run typecheck` / `npm run lint` / `npm run format:check` | Each of those on its own (`npm run lint:fix`, `npm run format` to fix)                                                 |
| `npm test`                                                    | The unit tests                                                                                                         |
| `npm run docs:check`                                          | Checks the docs (below)                                                                                                |
| `npm run test:db`                                             | The database tests (pgTAP) and the data-layer and route tests against the local stack                                  |
| `npm run test:pgtap` / `npm run test:routes`                  | One half of `test:db`                                                                                                  |
| `npm run test:security`                                       | The pen test: attacks on the routes, the API and the database                                                          |
| `npm run test:e2e`                                            | Every journey in a real browser, desktop and phone ([testing.md](testing.md))                                          |
| `npm run fn:check` / `npm run fn:lint` / `npm run fn:test`    | The Edge Functions (`supabase/functions/`) type-checked, linted and tested with Deno (in `npm run check`)              |

### Watching a journey (the tests teach)

| Command                       | What it does                                                                                                                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run e2e:all`             | All in one: checks the test ports are free, reseeds the database with the full demo, then runs every journey at full speed, desktop and phone (before a big change)                                                     |
| `npm run e2e:tour`            | All in one, for people: the same checks and reseed, then every desktop journey at human speed in a real browser, each step captioned. `npm run e2e:tour -- <spec>` for one journey. The pace is set in `scripts/e2e.ts` |
| `npm run e2e:teach -- <spec>` | Runs a journey in a real browser window, slowed down, with a caption for each step: who is acting and what they do. For example `npm run e2e:teach -- e2e/specs/personas/owner-gets-ready.spec.ts`                      |
| `npm run e2e:ui`              | Playwright's own window: pick a test, run it, step back and forth through every screen                                                                                                                                  |

`E2E_SLOWMO` (default 350) and `E2E_TEACH_PAUSE` (default 1600) slow
`e2e:teach` down further, in milliseconds. Needs the local stack with the
full demo (`npm run db:seed -- --yes`), and nothing else using ports
5730 and 5739. The
matrix of who is covered is in [testing.md](testing.md).

### Course content and emails

| Command                       | What it does                                                                                                                                    |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run catalog:build`       | Rebuilds the course catalog from the code, after a level, task or sign changes ([progress.md](progress.md))                                     |
| `npm run drill:voices`        | Records the theory drill's question and answer clips with ElevenLabs, only what is new or reworded ([lessons.md](lessons.md), The theory drill) |
| `npm run lessons:check`       | Lists every problem in the theory and board lessons ([lessons.md](lessons.md)); the same check runs in `npm test`                               |
| `npm run emails:build`        | Rebuilds Supabase Auth's code emails (`supabase/templates/`) from the React Email components                                                    |
| `npm run notifications:build` | Writes the notification kinds from the code to `supabase/catalog/notification-kinds.json` and its seed ([notifications.md](notifications.md))   |
| `npm run emails:preview`      | Writes every email with sample words to `.email-preview/` to open in a browser                                                                  |

### Pictures, cars and files

| Command                            | What it does                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build:cars`               | Builds the board's cars from their downloaded models, their wrap templates, finish and light copies (`build:car-wrap`, `build:car-finish`, `build:car-lite` on their own) |
| `npm run build:car-thumbs`         | Photographs each car, plain and in each school's paint                                                                                                                    |
| `npm run build:sponsors`           | Builds each sponsoring school's paint and logo from its brand file                                                                                                        |
| `npm run render:sponsor`           | Renders a school's paint on every car with Blender, to check it                                                                                                           |
| `npm run livery:publish -- <slug>` | Uploads a school's livery as a draft for staff to preview and publish ([livery-generation.md](schools/livery-generation.md))                                              |
| `npm run promo:publish -- <slug>`  | Uploads a partner's promotion (an exclusive livery or an ad) for staff to switch on                                                                                       |
| `npm run board:stills`             | Photographs the 3D board on each painted part, for the board words' popups ([lessons.md](lessons.md))                                                                     |
| `npm run build:brand`              | Draws every icon from the mark in `app/lib/brand-mark.ts`                                                                                                                 |
| `npm run build:pwa`                | Takes the installed app's install screenshots                                                                                                                             |
| `npm run build:og`                 | Draws the site's pictures into `public/og/`: the board's 3D still and every social card, at 2x, the same on every environment                                             |
| `npm run build:sign-images`        | One picture per sign page, and the printable signs chart                                                                                                                  |
| `npm run build:board-pdf`          | The Model Town Board questions as a PDF to print                                                                                                                          |
| `npm run ping-indexnow`            | Tells Bing and the other IndexNow search engines about the sitemap's pages                                                                                                |

## How these docs stay true

```bash
npm run docs:check
```

fails when a backticked repo path such as `app/lib/school/action.server.ts` no
longer exists, a relative link is broken, or a doc contains an em dash. It
reads every file under `docs/`, plus `seed/README.md` and
`supabase/schemas/README.md`, and runs in `npm run check` (so before every
push). A path
also counts when the same path with `.example` added exists, so a git-ignored
local file passes through its checked-in example. The script is
`scripts/docs-check.ts`.

The prose itself is not checked. When you change behaviour, search `docs/`
for everything you touched, not only the obvious page.

## House rules

- **As is, never as was.** Present tense. Describe what the code does now,
  not what it used to do or how it was decided.
- **Name the file and the function.** A claim about behaviour says where it
  lives, as a backticked path, so a reader can check it and `docs:check` notices
  when it moves.
- **One home per number.** A rule's value lives in one place (a SQL function,
  a plans row, a constant). Prose links to it rather than repeating it, unless
  a worked example needs the number.
- **Write for two readers.** Overviews and console guides make sense to
  someone who has never seen the code; stories and references can assume a
  developer but still say why.
- **No em dashes** (U+2014): `docs:check` refuses them. Plain, short sentences.
