# @workspace/typescript-config

The compiler settings every workspace extends (thinkrush's, with DriveRush's
`allowImportingTsExtensions` for the Deno-shared code):

- `base.json`: full strictness, `noUncheckedIndexedAccess`, no emit.
- `node.json`: scripts and Node-only code.
- `react.json`: the DOM and JSX.
- `vite.json`: `react.json` plus Vite's client types (the apps).
