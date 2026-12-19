# DriveRush

Built like the thinkrush monorepo: npm workspaces and Turborepo, packages
named `@workspace/<name>` (owner, 2026-12-18; `docs/live/monorepo.md`). React
Router 8 (loaders, actions, fetchers), Supabase schema first, a typed data layer, zod forms on
remix-hook-form, shadcn everywhere. Docs index: `docs/README.md` (thinkrush's
layout: flat guides, and `docs/schools/` for the schools platform with
overview, how-it-works, reference, console, operations, changing-things,
payments, media, glossary). Guides: `docs/forms-and-data.md`, `docs/ui.md`,
`docs/database-access.md`, `docs/3d.md` (all 3D: React Three Fiber v9,
drei, `@react-three/rapier`, test-renderer tests). `npm run docs:check` (in `check`) fails on a
missing backticked path, a broken link or an em dash in the docs.

## Layout

- The workspace: `apps/web` (`@workspace/web`, driverush.ke on Netlify: the
  app, `public/`, its `scripts/`, `seed/`, `test/`, `e2e/`, `.env*`),
  `apps/live` (`@workspace/live`, live.driverush.ke on Cloudflare: React
  Router in data mode on Vite, the class screens on a mock class in
  `app/components/class/` and `app/lib/class/` (a zustand store per class),
  `worker/`,
  `cloudflare.config.ts`, deployed by Workers Builds on a push to `main`;
  `docs/live/`), `packages/ui` (`@workspace/ui`),
  `packages/board-core` (`@workspace/board-core`: the board's model and
  rules, no React or three.js: geometry, network, tasks, referees, fault
  words, the rule groups and switch (`rules.ts`), `fullBoardSvg`; both
  apps import it),
  `packages/board-3d` (`@workspace/board-3d`: the board's 3D, shared by
  both apps: the table, room, cars and liveries (`toSponsor`), the
  loaders, `BoardStage`, road props, the board's Rapier physics
  (`physics.ts`, both apps); `docs/3d.md`),
  `packages/live-protocol` (`@workspace/live-protocol`: a live class's
  state and messages, no React: the board document and its ops, the
  class, `serve` (what the class does with each message) and `reduce` (a
  screen's copy); the live app's mock runs it, the Durable Object will),
  `packages/session` (`@workspace/session`: one sign-in for both sites,
  the Supabase session cookies on `.driverush.ke` in production; the live
  app signs in through the main site's `/auth/live?to=`),
  `packages/eslint-config`, `packages/typescript-config`. `supabase/`,
  `docs/` and the repo's own `scripts/` (prepush, docs-check, db-diff) stay
  at the root. Packages are source only (`exports` point at `.ts`/`.tsx`);
  a package never imports an app. Paths below and in the docs without
  `apps/` or `packages/` are the web app's (`app/...` is `apps/web/app/...`;
  `docs:check` looks there too).
- `app/database/`: every Supabase call, one typed function per read or change
  (client first; reads throw, writes return a `Result`). Clients in
  `supabase/`, generated types in `types/database.ts` (never edit; run
  `npm run db:gen-types`), names in `types/index.ts`.
- `app/schemas/`: zod schemas for every form and inline action.
- `packages/ui/src/components/ui/` (`@workspace/ui/components/ui/<name>`):
  shadcn components in the house look, shared by both apps; `ui/forms/` is
  the field kit (`server` for route actions, `client` for browser forms).
  Beside them the house icons (`components/icons/`), `cn`
  (`@workspace/ui/lib/utils`), `money`, and the design system both apps'
  stylesheets import first (`@workspace/ui/globals.css`, `fonts.css`). Add
  a shadcn component from `packages/ui` (its `components.json`).
- `app/lib/forms/`: `useServerForm`, `validateForm`, `useInlineAction`,
  honeypot, flash toasts. `app/lib/auth/require.server.ts`: the gates every
  account loader and action opens with.
- `app/routes/api/`: resource routes for fetchers.

## Rules

- Routes and components never call `supabase.from/rpc`; add a function in
  `app/database/` instead.
- Forms that post: `useServerForm` + `<HoneypotInputs />`; actions validate
  with the same schema (`validateForm`) and answer with
  `dataWithSuccess`/`dataWithError`. One-tap changes: `useInlineAction`.
- Every loader and action of an account route starts with `getRequestClient`,
  `requireUser` or `requireStaff`.
- Every control is a shadcn component (see `docs/ui.md` for the few kept
  custom on purpose). House icons, colour tokens, the traffic-light loader for a page or
  section (a button waiting on its action shows shadcn's spinner, `ui/spinner`).
- Code style: Prettier with semicolons and Tailwind class sorting; ESLint
  (sorted imports, `import type`, `type` over `interface`); full TypeScript
  strictness including `noUncheckedIndexedAccess`.

## Commands

- Every command runs from the root: the workspace's own (`dev` starts both
  apps, `dev:web` on 5730 and `dev:live` on 5770; `build`, `typecheck`,
  `lint`, `test` go through Turborepo to each workspace, then the root's
  `scripts/`), and every web app command (`db:seed`, `e2e:all`,
  `setup:production`, ...) handed to `@workspace/web`. One workspace:
  `npm run <script> --workspace=@workspace/live`.
- `npm run check`: typecheck, lint, format check, docs, unit tests, every
  workspace.
- `npm run lint:fix`, `npm run format`.
- Local stack: `npm run db:start` (ports 54720-54729), `npm run db:reset`
  (migrations plus the test personas in `supabase/seeds/local_demo.sql`;
  every demo password is `driverush-local-1`). Local codes land in Mailpit at
  http://127.0.0.1:54724.
- Full demo: `npm run db:seed` (Snaplet, `seed/`: 6 schools, ~45 learners in
  every state, progress; your own su from `SEED_SU_EMAIL` in `.env.local`,
  never committed: the repo is public). `npm run db:refresh` = `db:sync` +
  `db:seed`. Guide: `seed/README.md`. Snaplet's client remembers where
  `seed/` was at its last `db:sync`: after the move into `apps/web`, run
  `npm run db:sync` once.
- One live environment, no staging and no CI (owner, 2026-12-08): git
  `main` is driverush.ke (one Supabase project on Free, one Netlify site,
  `driverush-ke` on the Personal plan),
  deployed by the native integrations (Netlify's Git deploy of `main` only,
  base directory the root, package directory `apps/web` (owner's Netlify
  settings), `apps/web/netlify.toml`, the web app's `npm run build` only building (it writes nothing to the
  database; the course catalog and notification kinds are migrations
  `npm run catalog:build`/`notifications:build` write, owner 2026-12-09;
  `@netlify/vite-plugin-react-router` makes the one server function);
  Supabase's GitHub
  integration applying `supabase/migrations`, the Edge Function and
  `supabase/config.toml`'s Auth settings through its `[remotes.production]`
  block (owner, 2026-12-08: git is the source of truth, push = deploy;
  `scripts/production/config.test.ts` stops a local value going live).
  Every setting (the Supabase keys too) is a Netlify environment variable
  set by `npm run setup:production` (`scripts/production/`), as are the
  Supabase secrets and one-time switches; the su
  is `npm run make-su -- <email>`. Backups are ours (Free keeps none):
  `npm run db:backup` weekly and before a risky migration, to
  `~/Backups/driverush/` (restore: `docs/deploying.md`, Backups). Guide: `docs/deploying.md`. Tests run
  before a push instead: husky's pre-push runs `npm run prepush`
  (`scripts/prepush.ts`: migrations append-only, `check`, `db:diff:check`,
  `test:db`, `test:security`, `e2e:smoke`, the journeys tagged `@smoke`;
  a push of docs only, every file under `docs/` or a `.md`, runs just
  `docs:check` and Prettier, `scripts/push-scope.ts`).
- Main only (owner, 2026-12-09): work is committed on `main` and pushed
  to `main`; small fixes go straight there. There is no `staging` branch
  and none is made again. A bigger piece of work may branch off `main`,
  merges back into `main` and its branch is deleted.
- `npm run db:advisors` (Supabase's dashboard advisors; must stay clean at WARN),
  `npm run db:lint` (function bodies).
- `npm run test:db` (pgTAP, database and route suites), `npm run test:e2e`
  (Playwright, on the full demo: `npm run db:seed -- --yes` first;
  reuses the dev server on 5730; desktop and phone projects).
  The specs are narrated journeys per persona. `npm run e2e:all` reseeds
  and runs everything at full speed; `npm run e2e:tour` reseeds and walks
  every journey at human speed with captions (`scripts/e2e.ts`); one spec:
  `npm run e2e:teach -- <spec>` or `npm run e2e:ui`. Who is covered:
  `docs/testing.md`.

## Database (Supabase, schema first)

- The database is defined in `supabase/schemas/` (source of truth) and loaded
  in the order of `supabase/config.toml` `schema_paths`. House rules:
  `supabase/schemas/README.md`.
- The baseline is live (owner, 2026-12-08): a schema change edits
  `supabase/schemas/`, then `npm run db:diff -- <name>` writes a new
  migration (never edit one `main` has: Supabase's GitHub integration ran
  it, and the pre-push hook refuses), `npm run db:reset`,
  `npm run db:gen-types`, `npm run db:sync` (the seed's view of the schema),
  `npm run test:db`, and `npm run db:diff:check` must pass.
  `npm run db:baseline` refuses. The functions' local secrets live in
  `supabase/functions/.env`, never `[edge_runtime.secrets]` (the
  integration would push them live). `config.toml` is the local stack's
  with one `[remotes.production]` block for every setting that differs
  live; its secrets are `env()`, project secrets set by
  `npm run setup:production`, never in the file.
- Every new function or table gets a row in
  `supabase/tests/database/000_security_manifest.test.sql`, and client grants
  only in `supabase/schemas/_grants/`.

## Accounts, progress, schools

- Accounts are required (owner, 2026-12-04; guide `docs/accounts.md`):
  nobody practises signed out. Every product page (the board, trainers,
  theory, `/learn`, `/home`, leaderboards, pass, account pages, dashboards,
  console) sits under `routes/layouts/signed-in.tsx` (twice in `routes.ts`:
  `signed-in-site`, `signed-in-app`), whose middleware
  (`lib/auth/gate.server.ts`) sends a guest to `/sign-in?next=` and an
  account not onboarded to `/welcome`; loaders read `signedInOf(context)`,
  the browser `useMe()`. Marketing and SEO pages stay public and
  prerendered; `/` sends a signed-in visitor to `/home` (head script).
  `gate-first.test.ts` keeps the map.
- Account pages are server actions (`routes/auth/`: `/sign-in`, `/sign-up`,
  `/sign-up/confirm`, `/forgot-password`, `/reset-password`, `/auth/google`,
  `/auth/callback`, `/sign-out`), no sheet: Google first (always; dev
  keys in `supabase/.env`), then email and
  password with a 6-digit code to confirm; a forgotten password is replaced
  with one; there is no code sign-in. The email a code went to rides in a
  signed cookie, never the URL. Staff roles count on a password or Google
  session, never a code one, and only after their authenticator code
  (owner, 2026-12-06: two-step sign-in, aal2; `private.signed_in_for_staff`,
  `/sign-in/two-step`; local demo staff on the secret in
  `test/support/totp.ts`); a reset signs in again with the new password. Auth emails (codes, "password changed")
  are React Email built into `supabase/templates/` (`npm run emails:build`),
  sent by Mailpit locally and Resend on hosted (a push to `main` applies
  `config.toml`'s templates and SMTP).
- Profiles (owner, 2026-12-04): right after sign-up `/welcome` asks a name,
  a username (`/<username>` is their profile) and public or private
  (`complete_onboarding`; settings `update_my_profile`; no client writes
  `profiles`). Rules in `_private/usernames.sql`, mirrored in
  `lib/profile/username.ts` (parity test; every first part of an address is
  reserved). Others see `@username`, a private one a lock and `m****`
  (masked in the database); the learner's current school and staff always
  see who they are (`private.can_see_learner`). Seeds and test personas are
  onboarded; `gift@learner.test` is not (for `/welcome`).
- Page chrome is the route tree's (owner, 2026-12-03): site pages sit under
  `routes/layouts/site-layout.tsx`, which draws the top bar, the footer and
  the phone's tab bar once (`SiteFrame`) and fades only its outlet
  (`PageTransition`); pages about one person sit under
  `routes/layouts/account-layout.tsx` (`privatePage`, no footer). A page
  never renders `SiteNav` or `SiteFooter`; to go without the chrome it sits
  outside the layout in `routes.ts`. Guide: `docs/ui.md`.
- Public pages are prerendered at build (`react-router.config.ts`, the list in
  `lib/prerender-paths.ts`); the rest render on request, public ones cached
  by the CDN (root `headers`, `lib/http-cache.ts`), pages behind the wall
  and about one person `private, no-store` (`privatePage`). So the root loader
  is the same for everyone: GA's bot check is `/api/visit`, an action's
  toast is read from `/api/flash` after a form settles (`useFlashToasts`).
  Loaders read the router's `url`, never `new URL(request.url)` (it keeps
  `.data`). Static text rides in loaders, not bundles: a sign's write-up
  (`road-sign-guide.ts`), one MDX body per page (`mdx-bodies.tsx`), the
  blog list (`blog.ts`, server only).
- Loading fast (owner, 2026-12-05; `docs/forms-and-data.md`, Loading data
  fast): a loader awaits only the page's frame and streams the rest through
  `stream()` (`lib/stream.ts`), drawn with `<Streamed>` and a skeleton
  (`components/ui/skeleton.tsx`; the traffic light only for full-screen
  waits, `docs/ui.md`). The learner's pages (`/home`, `/learn`, `/theory`,
  the board's levels) stream the learner's snapshot
  (`lib/progress/snapshot.server.ts`, `<WithSnapshot>`): the progress hooks
  read it until the phone holds the learner's progress, then the phone, and
  a client move answers from the phone (`learnerClientLoader`). The wall
  keeps the profile ten minutes in a signed cookie (`dr_me`,
  `lib/auth/me-cookie.server.ts`; `forgetMe` where it changes). Fetchers are
  for interaction, not first paint. `Server-Timing` on every answer.
- Signed in: progress stores sync to `learner_progress` (`app/lib/progress/`),
  one row per track and store, merged across phones (`merge.ts`); every
  moment of practice is also an event (`app/lib/progress/events/`: emit, an
  IndexedDB outbox, flush triggers) the database builds progress tables
  from, which schools and staff read. Theory also keeps Gonasi's lesson,
  chapter and course progress (block weight answered; owner, 2026-12-02):
  `learner_{lesson,chapter,course}_progress`, recomputed with every summary
  refresh, read by the learner through `my_theory_progress()`; the phone
  counts the same way offline. Guide: `docs/progress.md`. The course
  catalog is built from code (`npm run catalog:build`). Signing out clears
  the phone's progress and the service worker's saved pages.
- Several passes, one progress each (owner, 2026-11-30): a learner has one
  own track (`learner_tracks`, made at sign-up) and one per school they paid,
  made at the first payment as a copy of the board they were on
  (`private.copy_track_progress`). Each pass has a `track_id`; passes on
  different tracks run in parallel, on one track back to back. Only the
  `board` store is per track (`TRACK_STORES`, `private.track_stores()`);
  every other store stays on the own track. The learner chooses which track
  the app loads (`choose_track` via `/api/me/tracks`; `MyPasses` and
  `PassChip` in `app/components/account/my-passes.tsx`; a new pass is
  chosen at once); `sync.ts` saves the old board, brings the new one down,
  keeps the board's own settings (`keepBoardSettings`) and reloads. Writes
  pass RLS `private.can_write_progress`: a school track only the board and
  only while its pass runs, so an ended pass is read-only (`trackEnded` in
  `paywall.ts`, `pass-wall.tsx`: "Renew it", "Use my own progress").
- Theory lessons (owner, 2026-12-01; `docs/lessons.md`; always on since
  2026-12-05): MDX in `app/content/theory/`, played block by block
  (`app/components/lesson/`), checked by `npm run lessons:check`. The second
  course in the catalog (lessons are levels of kind `lesson`, plus
  `catalog_blocks` and `catalog_skills`); the `theory` store and its events
  (`block_answered`) live on the own track; schools see chapters, scores and
  weak skills. Chapters 1 to 3 and each chapter's first lesson are free.
- Board lessons (owner, 2026-12-04; `docs/lessons.md`, the board course
  section): the same player teaches the Model Town Board. Lessons teach,
  drives practise: a `lesson` level in `app/lib/board/curriculum.ts`
  (`replaces` the decks and watch levels it took over), MDX in
  `app/content/board/`, at `/model-town-board/learn/:lesson`, progress in
  the per-track `board-lessons` store. Always the real 3D table, never a
  flat board, popups included: one table a lesson
  (`components/lesson/board/board-stage-host.tsx`), its camera directed
  (`app/lib/board/director.ts`; questions answered from the seat). Board
  blocks play like theory's scenes (`board-scene.tsx`: the watch-first
  gate, "your turn", crossed-out answers, a `because` for every wrong move,
  Show me, captions, Watch again and ½×); board words are glossary terms
  whose pictures are 3D stills (`npm run board:stills`, `<Peek board>`).
  Every question fits an iPhone SE (`e2e/specs/board-lessons.spec.ts`,
  the `iphone-se` project; a board block's question at most 80 letters).
- The board's rules switch (owner, 2026-12-19): rule groups in
  `@workspace/board-core/rules` (lanes and lines, keep left, stop lines,
  kerbs, no standing, other cars) that the referees drop when off
  (`roadStep`'s `rules`, `withRules`); a graded task always judges every
  rule, free drive keeps the learner's own (`BoardSettings.rules`, "Rules in
  free drive" in the board's settings), a live class the host's (Rules tab).
- All 3D is R3F, drei and live `@react-three/rapier` (owner, 2026-12-04;
  `docs/3d.md`): no hand-built three.js in components (ESLint), models
  through typed `useModel`, physics only in `<SteppedPhysics>`. The board
  is `components/board/table/` (a 3D stick in a drei `Hud`, `CameraControls`,
  diorama, mirror and reflections on high, "Watch your drive" replay,
  `/tools/shots`); the lesson scenes' traffic runs live in the phone
  (`world3d/sim-world.tsx`, brains in `lib/lesson/sim/`), nothing baked.
  Tests: `*.r3f.test.tsx` (Vitest project `three`); costs:
  `npm run scenes:budget` (low tier, CPU 6× slower, `DEV_URL`).
- `useEntitlement()` / `liveryRule()` (`app/lib/auth/entitlement.ts`):
  `my_entitlement()` answers for the chosen track (tier school/paid/free,
  `full_access`, `pass_ends_at`, `writable`, `other_running`): the school's
  livery on a running school pass, otherwise the usual turns.
  `hasFullAccess()` (a pass is running on the chosen track) is the one gate
  for locked content; `app/lib/board/paywall.ts` says what is locked
  (`levelFree`: units 1 and 2 and the first level of every other unit are
  free, plus one mock try; a `?task=` is its level's) and `use-paywall.ts`
  asks it in the game and the level lists, wherever accounts are on (owner,
  2026-12-03: no launch switch). Sign trainers: 3 rounds a day each without
  a pass (`app/lib/signs/limits.ts`, counted in the synced sign stores).
  What is free and paid is said by one compare card
  (`app/components/pass/compare.tsx`); the course map is `/learn`.
- Pay to join (owner, 2026-11-30): a school's add (`school_add_student`) is
  a private invite with no account on it. The learner joins only by paying
  the school's pass: Join (account menu, `/account/schools`) and the invite
  email open `/pass?invite=<linkId>`, and `settle_payment` enrols them
  (link `pending` to `active`). Sign-up takes up no invite of any kind.
  `learner_accept_school_link` only rejoins a school whose pass still runs
  on the learner's track for it. "No thanks" is private
  (`school_invite_declines`): to the school it stays pending until it
  lapses, and resending emails nothing. Links have no month and no
  reminders; a pass ending leaves the link `active` and the school sees
  "Pass ended (view only)". A school sees only its own track and pass
  (`school_student_progress`); a release stops that, and the learner keeps
  the pass and its livery until it ends. The nightly job only does the
  books. A link records how they came (`source`: `invite`, `bulk`,
  `school_code` = "Joined by themselves") and `added_by`.
- Current and past students (owner, 2026-11-30): a link is current
  (`private.link_is_current`, `students/functions/current_students.sql`)
  while pending until 30 days after its invite lapsed, or active until 30
  days after `school_student_links.pass_ends_at` (kept by triggers). The
  dashboard reads current links only (partial indexes); the roster and CSV
  take `when=past`. `linkIsCurrent` in `app/lib/school/student-filters.ts`
  mirrors it (parity test `test/db/current-students.test.ts`).
- Who does what with a school (owner, 2026-11-28): most schools are not
  tech savvy, so DriveRush staff set them up from the console: profile and
  logo, branches, admins, livery, then hand-over (a guided list on the
  school's Set-up tab). Never students, the price or the bank: the database
  refuses staff on students (`private.can_manage_branch`) and
  `schoolAction` allows staff only its `STAFF_INTENTS`. The console reuses
  the owner's own pages and modals through `SchoolScopeProvider`
  (`lib/school/use-school.tsx`). Admins staff invite while a school is in
  set-up are emailed at hand-over (`admin_hand_over_school` queues them), and the owner's
  email says what is done and left. Staff never enter `/school/:schoolId`:
  its loader answers staff with `staff`. The owner does the
  rest, led by "Get your school ready" on their overview. A school is public
  (site, board) only when active with a logo, profile text and an open
  branch: `private.is_active_school`, mirrored by
  `database/schools/readiness.ts`.
- Joining a team is a yes (owner, 2026-11-30): `school_add_admin` and the
  hand-over always make a pending invite (never "added"; the school never
  learns if the email has an account); the person accepts or declines
  (`school_accept_member_invite` / `school_decline_member_invite`, matched to
  their confirmed email). `/school` lists invitations first, then
  `my_schools()`, and opens the last school used (cookie `dr_school`,
  `lib/school/last-school.server.ts`). People run several schools: the
  school switcher (`components/school/school-switcher.tsx`, `DashShell`'s
  `switcher`) and the account menu list them. Declined invites show on the
  Team page for 30 days.
- Every invite (a student's or onto a team) is open 7 days after it was last
  sent (owner, 2026-12-01; `private.invite_lifetime`, mirrored by
  `INVITE_DAYS` in `app/lib/school/invites.ts`, parity test); sending again
  reopens it. The Invites page (`/school/:schoolId/invites`, console tab;
  `school_invites`, `school_invite_counts`) gives each one status: waiting
  (and its last day), expired, accepted, declined or withdrawn.
- Admins work across every branch (owner, 2026-11-30):
  `private.can_see_branch` is any owner or admin of the branch's school,
  `can_manage_branch` that plus the school active (never staff). An
  admin's `school_member_branches` is only the forms' default
  (`defaultBranchId`, `lib/school/branches.ts`). Admins read Team and
  Branches; bank, price, profile, team and branch changes, Money and
  invites stay the owner's. Policies use
  `school_id in (select private.my_school_ids())` (and
  `my_owned_school_ids()`).
- `/school/:schoolId` (owners, branch admins) is a dashboard on the same
  frame as the console (`DashShell`): `layouts/school-layout.tsx` reads
  everything once (`lib/school/load.server.ts`), the pages under it
  (`routes/school/`: overview, students, invites, activity, passes, team, branches,
  profile, cars)
  have no loader and read it through `useSchool()`, every action hands to
  `lib/school/action.server.ts`. Pages show and link; every change is a
  modal route over its page (adds, a student's move/release/withdraw, an
  admin's branches/remove, a branch's edit, the price, the bank, the
  profile, a logo, a branch's details). Only "Email again" is one tap. The console (`/console`,
  staff) is a dashboard like thinkrush's admin: `layouts/console-layout.tsx`
  (side menu from `lib/console/nav.ts`, top bar) around one page per
  section (`routes/console/`: overview, schools, liveries, payments, staff), built
  from `components/console/shell.tsx` (`PageHeader`, `Section`, `StatTile`).
  Create and add forms are modal routes over their list (`schools/new`,
  `staff/grant`; `components/console/route-modal.tsx`), never a dialog kept
  in state. On a phone a big modal (`md` and up) fills the screen; a small
  one stays a card. The console layout's middleware asks the gate once per
  request (`consoleGateMiddleware`); each page's loader reads it with
  `consoleGateOf(context)` and returns `GATED` for anyone turned away. One
  school (`/console/schools/:id`, owner 2026-11-28) is a layout page inside
  the console, not a modal: "All schools" goes back to
  the list with its search (`useConsoleSchoolPath`), a header, tabs that
  are child routes (set-up, profile, branches, team, students, livery,
  payments, sponsorship; `RouteTabs`) and every change a modal route over
  its tab (`ModalForm`, `ConfirmModal`). Tabs have no loader and read the
  frame's through `useConsoleSchool()` / `useSchool()`; the frame's
  `shouldRevalidate` skips a re-read on a plain tab switch (the school
  layout and console layout do the same), and the root keys its page
  transition (React `<ViewTransition>`, `motion.css`) on the frame
  (`frameKey`, the first route under the root) so a dashboard is not
  remounted or faded between its own pages. A dashboard's error boundary
  keeps its menu when the frame loaded. A
  school created with no owner is `setup` (hidden everywhere) until handed
  over. The
  service worker and robots.txt leave `/school`, `/console`, `/auth`, `/api`
  alone.
- Payments (owner, 2026-11-25/26; `docs/schools/payments.md`): learners buy
  passes of one calendar month (owner, 2026-12-06; never 60 days) through
  Paystack (`app/lib/payments/`); schools pay nothing and earn through a
  Paystack subaccount split. The own pass is a month at KES 1,200 list, or
  three months (`learner_pass_3m`); the 30-day extension is gone. One pass at
  a time per track (`pass_running`: renew once it ends; other tracks still
  run in parallel; a raced second payment queues and is audited). Prices are
  the su's (owner, 2026-12-06; `billing/functions/pricing.sql`,
  `/console/pricing`, never plain staff): own pass list prices, price offers
  on own passes only (`price_offers`, `private.current_price`; the launch's
  KES 10 December month), the school pass's terms, free time for a learner
  (`admin_grant_time`), free passes emailed to testers (owner, 2026-12-18;
  `free_pass_invites`, `/console/free-passes`, `/free-pass/:inviteId`: only
  that confirmed email starts it, as free time; testers count, tagged),
  every change in `platform_audit_events`; a payment
  fixes its amount, length and offer at checkout. A school's price is never
  discounted; an invite link shows only its pass; `/pass` leads with the own
  pass and "I go to a driving school" is the fallback. DriveRush's cut of a school pass is the school's deal
  (owner, 2026-12-03; `school_deals`, append-only), a percentage of the
  school's price (owner, 2026-12-06): `driverush_percent` 10 to 50 (40 by
  default since 2026-12-10, the plan's `default_percent`), set by staff at "New school" and
  changed with "Change deal" on its console Payments tab, for a term (6
  months), emailed to the owner as the DealNotice with the agreement PDF
  (`deal_notice`, queued by the database), read on `/school/:schoolId/agreement` (and
  `agreement.pdf`) where the owner says they read it; the owner and staff
  hear 30 days before it ends. The checkout fixes the cut in shillings,
  rounded down (`private.deal_cut_kes`, `percent_of`; the app's `cutOf`,
  parity test `test/db/deal-cut.test.ts`), with `payments.deal_percent`.
  A school sets any price at or above `private.school_min_price(school)`
  (one flat KES 100 for every school, `min_school_price_kes`), no ceiling;
  the school's part pays Paystack's fee (`bearer: "subaccount"`; the cut
  goes as an exact `transaction_charge`). The owner sends
  the bank, staff approve it (`school_request_bank`, `admin_review_bank`);
  a waiting bank can be replaced or withdrawn (`school_withdraw_bank`). A
  live bank stays 30 days and 3 are sent in 30 days unless staff allow an
  early change (owner, 2026-12-19; `billing/functions/bank_rules.sql`,
  asked by the payments function before Paystack); the console lists
  subaccounts Paystack still needs verified (`admin_subaccounts_to_verify`).
  DriveRush is Paystack's source of truth
  (owner, 2026-12-11): every subaccount we make is recorded
  (`school_subaccounts`), `private.paystack_expected` says what each
  should hold (the deal as `percentage_charge`, never 0; on or off; the
  school's name, owner contact, `metadata.school_id`), and
  `payments/paystack-sync.ts` fetches, updates and records it: when a
  trigger marks the school (`paystack_sync_requested_at`, woken by
  `kick_payment_jobs('paystack')`), after every bank route and
  `/split-sync`, and in the reconcile sweep (adopts ours, never touches a
  subaccount without our `school_id`). Paystack is the truth for money (owner,
  2026-12-15): payouts are imported every two hours, a school's by its
  subaccount's number, never its code; the daily check
  (`private.record_paystack_check`, `paystack_checks`) compares payments,
  fees, payouts and sales with Paystack's and tells staff
  (`paystack_out_of_step`; "In step with Paystack" on `/console/finance`). A school adds, invites and
  enrols no students until an approved bank is live
  (`private.school_takes_payments`, `payments_not_ready`) and its owner
  accepted the deal in force ("I accept" on the agreement;
  `private.school_deal_accepted`, `deal_not_accepted`): no adds, no
  joining by invite or code (`school_not_taking_students`; its own
  students still renew), not in "Find my school"; reminders at 3 and 7
  days (`deal_to_accept`, staff `deal_not_accepted_staff`).
  Paying a school's pass is how a learner joins it (owner, 2026-11-30); a
  school pass needs an invite or enrolment (`p_link_id` of
  `start_pass_checkout`) or the school's code, and the school must be public
  (`private.is_active_school`) and take payments. Joining by yourself (owner,
  2026-12-05; `billing/functions/self_enrolment.sql`): "Find my school" on
  `/pass` searches paying schools (`pass_school_search`, `/api/pass-schools`,
  `AsyncSearchableDropdown`); a learner the school did not bring (no invite,
  pending or lapsed, and not enrolled by it) pays a KES 200 self-enrolment
  fee on every pass (`self_enrol_fee_kes` of the `school_pass` plan; KES 6 of
  it left with the school for Paystack's fee, so its part is untouched;
  ledger 4030, earned at the sale) until the school enrols them as its own
  (`school_enrol_self_joined`, "Enrol as your student"). Their branch is
  optional, a searchable dropdown (`SearchableSelectField`); left empty
  it is the school's first open branch, and the school sees which
  (`school_student_links.branch_choice`: `picked`/`assigned`, cleared by a
  move). `/pass` (offers, "you already have a pass",
  renewals, `rejoin`), `/pass/done`,
  every Paystack call is Supabase's (owner, 2026-12-09: the Edge Function
  `payments`; `/webhook` signature-gated, `/confirm`, `/checkout`,
  `/bank-request`, `/bank-set`, `/bank-review`, `/refund` with the caller's
  session, from `app/database/billing/paystack-changes.ts`; the bank list in
  `paystack_banks`, refreshed daily), the dashboard's Passes tab, the
  console's Payments page (every payment, month totals, banks to check).
  `PAYSTACK_SECRET_KEY` is a Supabase project secret only, never in Netlify
  (it also signs the webhooks; Paystack has no webhook secret). Payments are mocked
  locally (owner, 2026-12-05): `npm run dev` starts the one stand-in
  Paystack (`e2e/support/fake-paystack.ts`, 5751, shared with the e2e and
  the local function) beside the app; production takes real money on the
  `sk_live_` key of Paystack business 2142058 (Gonasi Systems, trading as
  DriveRush, registered; it pays Gonasi Systems' bank), since 15:36 Nairobi
  on 2026-12-15 (owner). Before it was the Starter Business "Gonasi"
  (1556840): what DriveRush recorded before the switch is that business's
  (`paystack_businesses`, `private.paystack_since`), left out of the check
  and the jobs and reconciled by hand (`docs/schools/payments.md`, Moving
  Paystack business).
- Launch marketing (owner, 2026-12-06; `docs/analytics.md`): Meta and
  TikTok pixels (`app/lib/ad-pixels.ts`, `META_PIXEL_ID`, `TIKTOK_PIXEL_ID`)
  load only after Allow on the consent bar
  (`components/consent/ad-consent-bar.tsx`), never in test or on `/tools`,
  `/school`, `/console`; first-touch attribution in the `dr_src` cookie
  (`app/lib/acquisition.ts`) saved once at `/welcome`
  (`learner_acquisition`), read by the growth page's ad channels and
  campaigns; the ads land on `/start` (noindex); the su's live offer shows
  in the bar under the top bar (`components/pass/offer-banner.tsx`, from
  `/api/pass-offer`).
- Live classes, the live deal (owner, 2026-12-18; `docs/live/economics.md`,
  `docs/schools/payments.md`, Live classes): a school opts in and DriveRush
  keeps `school_deals.live_percent` more of each pass (the su's default 10,
  range and ceiling in `live_settings`, `/console/live`). Switching is a new
  deal (`private.set_live_deal`: the owner's `school_set_live` on
  `/school/:schoolId/live`, accepted as made; staff's
  `admin_set_school_live` on the console Payments tab, which the owner
  accepts), carried by "Change deal" and later deals; once on, the owner
  cannot switch off for 7 days (`private.live_locked_until`, owner
  2026-12-19; staff can). On only for an active
  school taking payments with its deal accepted (`private.live_blocked`),
  paused when that stops. The checkout fixes `payments.live_share_kes`
  inside DriveRush's share; Paystack's `percentage_charge` is deal plus
  live. Weekly hours: `private.live_allowance`, mirrored by
  `lib/live/allowance.ts` (parity test `test/db/live-allowance.test.ts`).
  The live part is in the platform fee account until it gets its own.
- Help for schools (owner, 2026-12-09; `docs/help-centre.md`): `/help`,
  public and prerendered, one MDX guide per task in `app/help/`, sections
  and the dashboard's Help button map in `app/lib/help-sections.ts`. A
  change to a school page, its buttons, limits or rules updates its guide
  (`HELP_FOR_PAGE` names it) in the same change.
  Public pages (help, marketing, llms.txt) never state DriveRush's cut,
  its default or its range (owner, 2026-12-10: each school's deal is its
  own conversation); a school reads its own percentage only on its
  dashboard, agreement and DealNotice. Nor do they describe the tech
  stack; the privacy page's list of processors stays (the law asks for it).
- Emails DriveRush sends itself (student and team invites, hand-overs,
  removals, deals, bank decisions, welcomes; owner, 2026-12-09: the site
  sends no email): the database function that makes the change queues it in
  the same transaction (`private.queue_email`, `public.outbound_emails`, pgmq
  `outbound_emails`, `docs/notifications.md`), and the Edge Function
  `notification-emails` renders (`_shared/emails/outbound.ts`) and sends it
  seconds after the commit through `supabase/functions/_shared/send-email.ts`
  (Resend live with its own `RESEND_API_KEY` and `EMAIL_FROM`, Supabase
  secrets only; Mailpit locally). Every email is a React Email
  component (`supabase/functions/_shared/emails/`, shared with the Edge Functions); the Auth code emails in `supabase/templates/`
  are built from them (`npm run emails:build`; a test catches drift,
  `npm run emails:preview` to look).
- Audit trail (owner, 2026-11-30; `docs/audit.md`): every change in a
  school calls `private.audit` in its own transaction, one append-only row
  in `school_audit_events` (who, `actor_role`, ids and from/to only). The
  owner reads all of it (`/school/:schoolId/activity`), an admin their own,
  staff everything (console school Activity tab); `school_student_history`
  for any member.
- Notifications (owner, 2026-11-30; `docs/notifications.md`): kinds are
  data from `supabase/functions/_shared/notification-kinds.ts`
  (`npm run notifications:build`, synced by `private.notification_kinds_sync`:
  retired, never deleted). An AFTER INSERT trigger on audit events
  (`private.route_audit_event`) and the daily job call `private.notify`:
  switches (school, else global, else default), scopes (all/mine/none),
  the actor never told, dedupe, live on `user:<id>` (the bell in the site,
  dashboard and console; `/account/notifications`, `/settings`). Email:
  pgmq `notification_emails`, pg_cron (`private.setup_jobs`) kicks the Edge
  Function `supabase/functions/notification-emails/` (Deno, bearer secret
  from Vault) which sends and acks; signed "Stop these emails" link
  (`/account/notifications/stop`, `EMAIL_TOKEN_SECRET`). Staff hear of banks
  through `bank_to_check`. `npm run fn:check|fn:lint|fn:test` for the
  Deno code.
- Dashboards: tabs and lists keep their state in the address
  (`useTabParam`, `useListParams` and `app/components/list/`, as thinkrush's
  admin); the school dashboard and console update live through private
  realtime topics (`school:<id>`, `console`; `use-live-revalidate.ts`).
  The account menu lists the learner's passes (which one plays) and links
  to the pass, the person's schools and the console.
  Test suites remove the schools and accounts they made
  (`test/support/leftovers.ts`).
- School profiles and liveries are data, not code (`docs/schools/media.md`):
  owners edit their profile and logos on the dashboard; DriveRush makes
  liveries locally and sends them to the hosted project
  (`docs/schools/livery-generation.md`: `scripts/sponsor-art`,
  `seed/fixtures/liveries/<slug>/`, then the console's Livery tab or
  `npm run livery:publish <slug>`) and publishes them from the console. A school's owner and
  admins see their cars in the live livery on "Your cars"
  (`/school/:schoolId/cars`), staff every livery on its Livery tab and
  `/console/liveries` (owner, 2026-12-16; `components/livery/fleet-gallery.tsx`,
  pictures taken in the browser by one hidden canvas, `lib/board/car-stills.ts`).
  A school fully set up (public, taking payments, its deal accepted, a livery
  live: `private.school_has_public_page`, `board_schools()`'s `page`; owner,
  2026-12-16) has its own public page, `/driving-schools-kenya/<name>`, with
  its profile, branches and cars, in the guide's list, the sitemap and
  `/llms.txt` (`lib/school-pages.ts`); no code per school. A
  roof board is optional (owner, 2026-12-04: ride-hailing partners such as
  Faras and Yego, and some schools, have none); a partner's exclusive
  livery is a promotion (`docs/schools/promotions.md`). The site's
  pictures (the three courses' 3D stills, every social card) are fixed files in
  `public/og/`, the same on every environment and for every school (owner,
  2026-12-05: no picture that changes with the day or the school; plain
  cars), drawn at 2x from `/tools/og` by `npm run build:og`
  (`app/lib/og-cards.ts`, `app/lib/stills.ts`); a redraw bumps their
  `?v=`; a still's blur is a build-time ThumbHash PNG
  (`app/lib/stills.gen.ts`). Liveries have no stills of their own.
  The app reads `board_schools()` once per few minutes
  (`app/lib/board/school-catalog.ts`); files live in the public
  `school-media` bucket, named by content, cached a year. Never put a
  school's art back in `public/`. The one exception (owner, 2026-12-14): `/schools`,
  the pitch page, carries six example saloons with their logos and roof
  boards in `public/schools-page/` (`components/for-schools/example-liveries.ts`),
  read by nothing else and shown as examples, not partners.
- Env (owner, 2026-12-05, gonasi's way; local mimics production): one
  checked set in `app/lib/env/schema.ts`, every value required everywhere,
  each described in `.env.example` (a test keeps them in step). `npm run dev`,
  `npm run build` and the server's start (`entry.server.tsx`) refuse to run
  without it; `npm run env:check`. Server code reads `getServerEnv()`, never
  `process.env`; the browser reads `clientEnv()` (the page's `window.ENV`),
  never `import.meta.env`. No boolean switches and no `VITE_` settings
  (`app/lib/env/no-switches.test.ts`): what differs follows `APP_ENV`
  (`APP_ENV` is development, test or production; `sk_live_` only in
  production, Resend in production, Mailpit in development and test, no
  analytics from test, the stand-in Paystack in development and test and
  Paystack itself in production). The Supabase keys are `SUPABASE_URL`,
  `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`, the names Supabase's
  own tools use. Tests start from
  `test/support/test-env.ts`. Production's settings: all from
  `npm run setup:production` (random secrets made once, given values asked
  once and kept in Netlify;
  `docs/launch-checklist.md`, `docs/deploying.md`).
