# DriveRush

The workspace behind driverush.ke and live.driverush.ke.

| Folder                       | What it is                                                     |
| ---------------------------- | -------------------------------------------------------------- |
| `apps/web`                   | driverush.ke: React Router 8, server-rendered, on Netlify      |
| `apps/live`                  | live.driverush.ke: live classes, in the browser, on Cloudflare |
| `packages/ui`                | The shadcn kit, icons and design system both apps share        |
| `packages/eslint-config`     | Lint rules every workspace extends                             |
| `packages/typescript-config` | Compiler settings every workspace extends                      |
| `supabase`                   | The database (schema first), Edge Functions, tests             |
| `docs`                       | The guides: start at `docs/README.md`                          |

```bash
npm install
```

```bash
npm run db:start
```

```bash
npm run dev
```

driverush.ke runs on http://localhost:5730 and the live app on
http://localhost:5770. Every command runs from the root; `docs/README.md`
lists them all.
