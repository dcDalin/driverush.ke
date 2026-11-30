# DriveRush documentation

DriveRush (driverush.ke) is a free trainer for the Kenyan driving test: the
Model Town Board on a 3D table, the road signs, and the NTSA test, for cheap
phones. Driving schools use it with their own learners through the schools
platform. The repository [README](../README.md) and `CLAUDE.md` cover setup
and the house rules for code.

## Where to start

| You are...                              | Read, in order                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Product, staff or a school's owner      | [business-model.md](business-model.md), [schools/overview.md](schools/overview.md), then [schools/console.md](schools/console.md)             |
| A developer new to the repo             | [database-access.md](database-access.md), [forms-and-data.md](forms-and-data.md), [ui.md](ui.md), then [schools/README.md](schools/README.md) |
| Working on schools, payments or media   | [schools/README.md](schools/README.md)                                                                                                        |
| On call, or something looks broken      | [schools/operations.md](schools/operations.md)                                                                                                |
| Deploying, or adding a setting          | [deploying.md](deploying.md), then [schools/operations.md](schools/operations.md#3-going-live-the-hosted-cutover)                             |
| Adding events or reading the numbers    | [analytics.md](analytics.md)                                                                                                                  |
| Learner progress, offline, Insights     | [progress.md](progress.md)                                                                                                                    |
| Adding a school's art, a car or a sound | [asset-rights.md](asset-rights.md), then [schools/media.md](schools/media.md)                                                                 |

## What is documented

| Doc                                      | Kind      | What it covers                                                                       |
| ---------------------------------------- | --------- | ------------------------------------------------------------------------------------ |
| [schools/](schools/README.md)            | Folder    | The schools platform: accounts, schools, students, dashboards, payments, media       |
| [database-access.md](database-access.md) | Patterns  | How the app reads and writes Supabase: clients, the typed data layer, results        |
| [forms-and-data.md](forms-and-data.md)   | Patterns  | Loaders, actions, fetchers, zod forms on remix-hook-form, inline actions, toasts     |
| [ui.md](ui.md)                           | Patterns  | shadcn components in the house look, the few kept custom, icons and colour tokens    |
| [business-model.md](business-model.md)   | Guide     | Who pays, the split, passes and tracks, the journeys, every edge case, decisions     |
| [deploying.md](deploying.md)             | Setup     | Staging and production from GitHub: every account, key and setting, and where        |
| [analytics.md](analytics.md)             | Reference | PostHog and Google Analytics: events, properties, dashboards                         |
| [progress.md](progress.md)               | Guide     | Practice events, the outbox and offline, merging phones, what schools and staff read |
| [asset-rights.md](asset-rights.md)       | Record    | Where every picture, model, sound and school's art comes from, and on what terms     |

The database's own rules (how a schema file is laid out, grants, tests) are in
`supabase/schemas/README.md`; the demo seed is described in `seed/README.md`.

## How these docs stay true

```bash
npm run docs:check
```

fails when a backticked repo path such as `app/lib/school/action.server.ts` no
longer exists, a relative link is broken, or a doc contains an em dash. It
reads every file under `docs/`, plus `seed/README.md` and
`supabase/schemas/README.md`, and runs in `npm run check` and in CI. A path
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
