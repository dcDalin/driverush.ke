# @workspace/ui

DriveRush's shadcn kit in the house look, shared by the web app and
live.driverush.ke (thinkrush's `packages/ui`). Source only: the apps compile
it, nothing is built here.

- `src/components/ui/`: the shadcn components (`@workspace/ui/components/ui/button`),
  and `ui/forms/` the field kit (`server` for route actions, `client` for
  browser forms).
- `src/components/icons/`: the house icon set (`<Icon icon={...} />`,
  `icons.ts`) and the tiny road signs it borrows from.
- `src/lib/`: `cn` (`utils`), `money`.
- `src/styles/globals.css`: Tailwind, the tokens, the light and dark
  palettes and the base layer. An app's stylesheet imports
  `@workspace/ui/globals.css` first.

Add a shadcn component from this folder (`npx shadcn add <name>`):
`components.json` writes it to `src/components/ui/`. Rules for the kit:
`docs/ui.md`.
