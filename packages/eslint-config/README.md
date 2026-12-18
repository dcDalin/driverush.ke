# @workspace/eslint-config

The lint rules every workspace shares (thinkrush's packages/eslint-config):

- `base`: TypeScript, sorted imports, `import type`, `type` over
  `interface`, no unused imports, Prettier last.
- `node`: `base` with Node's globals, for scripts.
- `react`: `base` with React, hooks, accessibility, Fast Refresh and the
  react-three-fiber props.

Each workspace's `eslint.config.js` spreads one of them and adds only its
own rules (the web app's 3D rules, for one).
