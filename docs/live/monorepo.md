# Live classes: the monorepo

The repository becomes a workspace of apps and packages, laid out like the
thinkrush monorepo (`CLAUDE.md`: "Built like the thinkrush monorepo"): npm
workspaces, Turborepo, packages named `@workspace/<name>`, and Supabase at the
root, shared by every app. Decided by the owner on 2026-12-18.

The move comes **before** any live code and changes nothing for users:
driverush.ke builds, deploys and behaves exactly as before. It is its own
change, pushed and checked on its own ([roadmap.md](roadmap.md)).

## Why a monorepo

- The live app needs the board: the 3D table (`app/components/board/table/`),
  its rules and physics (`app/lib/board/`), the cars and their liveries. One
  copy, used by both apps, so a fix to the board fixes both.
- It also needs the house UI (`app/components/ui/`), the typed Supabase
  functions (`app/database/`) and the zod schemas (`app/schemas/`).
- The two apps deploy differently (Netlify and Cloudflare) and load different
  things (the main app never ships the video code; the live app never ships the
  marketing pages).

## The layout

```
driverush.ke/
├── apps/
│   ├── web/                 @workspace/web: driverush.ke, today's app, on Netlify
│   │   ├── app/             (today's app/, unchanged inside)
│   │   ├── public/
│   │   ├── netlify.toml
│   │   ├── react-router.config.ts
│   │   └── vite.config.ts
│   └── live/                @workspace/live: live.driverush.ke, on Cloudflare
│       ├── app/             the SPA: routes, class screens, media, networked board
│       ├── worker/          index.ts (Hono routes), class-room.ts (the Durable Object)
│       ├── public/
│       ├── react-router.config.ts   (ssr: false)
│       ├── vite.config.ts           (@cloudflare/vite-plugin)
│       └── wrangler.jsonc
├── packages/
│   ├── board/               @workspace/board: the 3D table and lib/board
│   ├── ui/                  @workspace/ui: shadcn in the house look, icons, tokens, the field kit
│   ├── database/            @workspace/database: the typed Supabase functions and generated types
│   ├── schemas/             @workspace/schemas: zod schemas for forms and actions
│   ├── live-protocol/       @workspace/live-protocol: class messages, the pose format, the allowance mirror
│   ├── env/                 @workspace/env: the checked settings, one schema per app
│   ├── eslint-config/       @workspace/eslint-config
│   └── typescript-config/   @workspace/typescript-config
├── supabase/                unchanged: schemas, migrations, functions, tests, config.toml
├── seed/                    unchanged
├── e2e/                     unchanged for now; gains the live specs
├── scripts/                 the root's scripts (prepush, docs-check, production)
├── docs/
├── package.json             workspaces, turbo scripts
└── turbo.json
```

## What moves where

| Today                                                                           | Moves to                 | Notes                                                                                           |
| ------------------------------------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| `app/` (everything else)                                                        | `apps/web/app/`          | `git mv`, so history follows                                                                    |
| `public/`                                                                       | `apps/web/public/`       | Except the board's models and textures, which move to `packages/board/assets/`                  |
| `netlify.toml`, `react-router.config.ts`, `vite.config.ts`, `components.json`   | `apps/web/`              | Netlify's base directory becomes `apps/web`                                                     |
| `app/components/board/table/`, `app/lib/board/` (except the `.server.ts` files) | `packages/board/src/`    | The `.server.ts` files (`school-catalog.server.ts`, `shots-data.server.ts`) stay in the web app |
| `app/components/ui/`                                                            | `packages/ui/src/`       | The field kit too                                                                               |
| `app/database/`                                                                 | `packages/database/src/` | `npm run db:gen-types` writes there                                                             |
| `app/schemas/`                                                                  | `packages/schemas/src/`  |                                                                                                 |
| `app/lib/env/`                                                                  | `packages/env/src/`      | Each app keeps its own schema of settings                                                       |
| `supabase/`, `seed/`, `e2e/`, `scripts/`, `docs/`                               | stay at the root         | Shared by both apps                                                                             |

The board's assets (cars, the lesson world's models, the sounds the board
plays) are copied into each app's `public/` at build by a small Vite plugin in
`packages/board`, keeping their content-hashed names, so both apps serve them
from their own origin with year-long caching.

## The steps

Each step leaves `npm run check` and `npm run prepush` passing.

1. **The workspace.** Root `package.json` with `"workspaces": ["apps/*",
"packages/*"]`, `turbo.json` (build, dev, typecheck, lint, test, with
   `dependsOn: ["^build"]` as thinkrush's), `packages/typescript-config` and
   `packages/eslint-config` from today's `tsconfig.json` and
   `eslint.config.js`. Prettier stays at the root.
2. **Move the app.** `git mv` today's app into `apps/web/`. Fix the paths in
   every script (`scripts/prepush.ts`, `scripts/dev.ts`, `scripts/e2e.ts`,
   `scripts/production/`), `playwright.config.ts`, `vitest.config.ts` (its
   `unit` and `three` projects), the husky hooks, and the `~` alias. The
   `~shared` alias to `supabase/functions/_shared/` keeps pointing at the root.
3. **Netlify.** In Netlify's settings: base directory `apps/web`, publish
   `apps/web/build/client`; `netlify.toml` moves with the app and its
   `ignore` script learns the new paths (a push that only touches `apps/live`
   does not build driverush.ke). Deploy, and compare the live site's pages,
   headers and cold start (`npm run cold-start`) with before.
4. **Extract `packages/ui`, `packages/schemas`, `packages/database`, `packages/env`.**
   Imports change from `~/components/ui/...` to `@workspace/ui/...`.
   `npm run db:gen-types` writes `packages/database/src/types/database.ts`.
5. **Extract `packages/board`.** The biggest step: the table, the board's
   logic, its tests (`*.r3f.test.tsx` in the `three` project, the pure tests in
   `unit`), and its assets. The board course, the lessons and `/tools/shots`
   in the web app import it. `docs/3d.md` and `docs/lessons.md` move their
   paths.
6. **The cookie.** The Supabase session cookie's domain becomes `.driverush.ke`
   ([operations.md](operations.md#the-cookie-change)).
7. **Add `apps/live` and `packages/live-protocol`** (empty app that signs in
   and shows "My classes"), deployed to Cloudflare. From here the live work
   begins ([roadmap.md](roadmap.md)).

## The docs

When the move lands:

- `scripts/docs-check.ts` adds `apps` and `packages` to the folders whose
  backticked paths must exist.
- Every doc's paths move (`app/...` becomes `apps/web/app/...` or
  `packages/<name>/src/...`); `npm run docs:check` lists every one to fix.
- `CLAUDE.md`'s Layout section is rewritten for the workspace.
- These live pages drop their placeholders for real paths as files appear.

## Rules in the workspace

- An app may import any package. A package never imports an app.
- `packages/board` imports nothing from `packages/database` or Supabase: it is
  the board, not the data. The web app and the live app each connect it to
  their own data.
- `packages/live-protocol` has no React and no three.js: plain TypeScript and
  zod, used by the browser and the Worker alike.
- The house rules in `CLAUDE.md` apply in every workspace (Supabase calls only
  in `packages/database`, shadcn controls, strict TypeScript with
  `noUncheckedIndexedAccess`, sorted imports, `type` over `interface`).
- `npm run check` at the root runs every workspace's checks through Turborepo,
  plus the root's own (`docs:check`, `fn:check`, migrations).
