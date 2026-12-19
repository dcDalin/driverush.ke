# Live classes: the monorepo

The repository becomes a workspace of apps and packages, laid out like the
thinkrush monorepo (`CLAUDE.md`: "Built like the thinkrush monorepo"): npm
workspaces, Turborepo, packages named `@workspace/<name>`, and Supabase at the
root, shared by every app. Decided by the owner on 2026-12-18.

The move came **before** any live code and changes nothing for users:
driverush.ke builds and behaves exactly as before. Steps 1, 2, 3, 4 (the ui
package only) and 7 (a hello world) below were done, pushed to `main` and
deployed on 2026-12-18; the rest come as the live work needs them
([roadmap.md](roadmap.md), [status.md](status.md)).

## Why a monorepo

- The live app needs the board: the 3D table (`app/components/board/table/`),
  its rules and physics (`app/lib/board/`), the cars and their liveries. One
  copy, used by both apps, so a fix to the board fixes both.
- It also needs the house UI (now `packages/ui/`), the typed Supabase
  functions (`app/database/`) and the zod schemas (`app/schemas/`).
- The two apps deploy differently (Netlify and Cloudflare) and load different
  things (the main app never ships the video code; the live app never ships the
  marketing pages).

## The layout today

```
driverush.ke/
├── apps/
│   ├── web/                 @workspace/web: driverush.ke, on Netlify
│   │   ├── app/             the app (the docs still write its paths as app/...)
│   │   ├── public/
│   │   ├── scripts/         the app's scripts (dev, e2e, builds, production)
│   │   ├── seed/            the full demo (Snaplet; builds progress with the app's code)
│   │   ├── test/  e2e/      Vitest's db, routes and security suites; Playwright
│   │   ├── netlify.toml     (Netlify's package directory)
│   │   ├── react-router.config.ts
│   │   ├── vite.config.ts  vitest.config.ts  playwright.config.ts
│   │   └── .env  .env.local  .env.example
│   └── live/                @workspace/live: live.driverush.ke, on Cloudflare
│       ├── app/             main.tsx, router.tsx (data mode), root.tsx, routes/
│       ├── worker/          index.ts: /api/*, then the app's files
│       ├── index.html
│       ├── cloudflare.config.ts   the Worker's typed settings (cf/config)
│       └── vite.config.ts         React, Tailwind, @cloudflare/vite-plugin
├── packages/
│   ├── ui/                  @workspace/ui: shadcn in the house look, the field kit,
│   │                        the icons, cn and money, globals.css and fonts.css
│   ├── eslint-config/       @workspace/eslint-config: base, react, node
│   └── typescript-config/   @workspace/typescript-config: base, react, vite, node
├── supabase/                schemas, migrations, functions, tests, config.toml
├── scripts/                 the repository's: prepush, docs-check, db-diff, check-deps
├── docs/
├── package.json             workspaces, turbo scripts, every old command delegated
├── turbo.json
└── tsconfig.json  eslint.config.js  vitest.config.ts   (for scripts/)
```

`seed/`, `e2e/` and `test/` went into `apps/web/` rather than staying at the
root as first planned: they import the web app's code (`~/...`), and the
live app gets its own suites.

## How it fits together

- **npm workspaces and Turborepo**, as thinkrush. `npm run dev` starts both
  apps (`dev:web` on 5730, `dev:live` on 5770); `typecheck`, `lint`, `test`
  and `build` run every workspace's own script through Turborepo, then the
  root's for `scripts/`. Every command the app had (`db:seed`, `e2e:all`,
  `setup:production`, ...) still runs from the root: the root's
  `package.json` hands it to `@workspace/web`.
- **Source-only packages.** A package's `exports` point at its `.ts` and
  `.tsx` files; the apps compile them. Each app's `tsconfig.json` maps
  `@workspace/ui/*` to the package's `src/` as thinkrush's do.
- **One design system.** Both apps' stylesheets start with
  `@import "@workspace/ui/globals.css"` and `@workspace/ui/fonts.css`;
  `globals.css` tells Tailwind to scan the package (`@source`).
- **Paths in the docs.** `npm run docs:check` looks for a backticked path in
  the repository, then in `apps/web/`, so `app/...`, `public/...` and
  `seed/...` stay the web app's. A path written without backticks in these
  live pages is one that is planned, not there yet.
- **Netlify.** Base directory: the repository's root (npm installs every
  workspace there). Package directory: `apps/web`, where `netlify.toml`
  lives; its paths are from the root (`publish = "apps/web/build/client"`,
  the build `npm run build --workspace=@workspace/web`). The ignore script
  (`apps/web/scripts/netlify-ignore.ts`) skips a push that touches only
  `apps/live/`, docs, tests or tooling.
- **After pulling the move.** `npm install` at the root, then
  `npm run db:sync` once: Snaplet's generated client remembers the folder
  `seed/` was in at its last sync and fails to find its config otherwise.
  The `.env` and `.env.local` files now live in `apps/web/`.
- **Cloudflare.** `apps/live/cloudflare.config.ts` replaces `wrangler.jsonc`
  (Cloudflare's Vite plugin 2 reads only that). `cf workers types` writes
  the Worker's `Env` into `.cloudflare/types/` (git-ignored, run by
  `typecheck`); `vite build` writes `.cloudflare/output/`; `npm run deploy
--workspace=@workspace/live` is `cf deploy`, which Workers Builds runs on a
  push to `main` (`npm run deploy:live`; [operations.md](operations.md#deploying)).

## The steps

1. **The workspace.** Done.
2. **Move the app.** Done, with `git mv`, so history follows.
3. **Netlify.** Done on 2026-12-18: in Netlify's site settings (Build and
   deploy, Build settings) the base directory is empty (the root) and the
   package directory `apps/web`. The first deploy of the workspace
   (`1adfd744`) serves every page checked (`/`, `/road-signs`, `/help`,
   `/schools`, `/model-town-board`, `/sign-in`, `/api/pass-offer`, the wall's
   redirect). Still to do: compare headers and cold start
   (`npm run cold-start`) with before the move.
4. **Extract the packages.** `packages/ui` is done (the shadcn kit, the
   field kit, the icon set, `cn`, `money`, the design system and the fonts).
   Still to come, each when the live app first needs it: packages/database
   (it imports several of the app's lib modules, which move with it),
   packages/schemas and packages/env.
5. **Extract packages/board.** Begun on 2026-12-19 with
   `packages/board-core` (`@workspace/board-core`): the board's model and
   rules with no React and no three.js (geometry, the road network, the
   cars' sizes, tasks, the referees, the fault words, the rule groups and
   the board's drawing, `fullBoardSvg`), so the web app, the live app and
   later the Worker judge a drive the same way. The web app imports it
   (`@workspace/board-core/<file>`); the live app draws the real board from
   it and gives the host the rules switch. Still to come in packages/board:
   the table, the board's
   logic, its tests (`*.r3f.test.tsx` in the `three` project, the pure tests in
   `unit`), and its assets. The board course, the lessons and `/tools/shots`
   in the web app import it. `docs/3d.md` and `docs/lessons.md` move their
   paths. The board's assets (cars, the lesson world's models, the sounds the
   board plays) are copied into each app's `public/` at build by a small Vite
   plugin in the package, keeping their content-hashed names.
6. **The cookie.** The Supabase session cookie's domain becomes `.driverush.ke`
   ([operations.md](operations.md#the-cookie-change)).
7. **`apps/live`.** A hello world for now (done, and live at
   live.driverush.ke since 2026-12-18): one page in the house look that asks
   the Worker's `/api/health`. It now signs in, shows "My classes", and
   runs a class's screens on a mock class, with packages/live-protocol
   beside it (2026-12-19, [status.md](status.md)).

## Rules in the workspace

- An app may import any package. A package never imports an app.
- packages/board and packages/board-core import nothing from
  packages/database or Supabase: they are the board, not the data.
  packages/board-core has no React and no three.js either, so a Worker can
  run it. The web app and the live app each connect it to
  their own data.
- packages/live-protocol has no React and no three.js: plain TypeScript and
  zod, used by the browser and the Worker alike.
- The house rules in `CLAUDE.md` apply in every workspace (Supabase calls only
  in the database functions, shadcn controls, strict TypeScript with
  `noUncheckedIndexedAccess`, sorted imports, `type` over `interface`).
- `npm run check` at the root runs every workspace's checks through Turborepo,
  plus the root's own (`docs:check`, `fn:check`, migrations).
