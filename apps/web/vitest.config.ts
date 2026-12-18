import { defineConfig } from "vitest/config";

// Kept apart from `vite.config.ts` so the React Router plugin never loads
// under test. Three projects:
//   unit    pure logic and components beside the code, `npm test`
//   three   3D components in Node with @react-three/test-renderer
//           (`*.r3f.test.tsx`, `test/support/r3f.tsx`), `npm test` too
//   db      database functions through the real API (local stack), `npm run test:db`
//   routes  route loaders and actions called directly with persona cookies
//           (local stack), `npm run test:routes`
//   security the pen test: attacks on the routes, the API and the database
//           as each persona (local stack), `npm run test:security`
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "app/**/*.test.{ts,tsx}",
            "test/seed/**/*.test.ts",
            "scripts/**/*.test.ts",
          ],
          exclude: ["app/**/*.r3f.test.tsx"],
          environment: "node",
          setupFiles: ["test/env-setup.ts", "test/physics-setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "three",
          include: ["app/**/*.r3f.test.tsx"],
          environment: "node",
          setupFiles: ["test/env-setup.ts", "test/support/r3f-setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["test/db/**/*.test.ts"],
          environment: "node",
          globalSetup: ["test/db/global-setup.ts"],
          setupFiles: ["test/routes/setup.ts", "test/env-setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: "routes",
          include: ["test/routes/**/*.test.ts"],
          environment: "node",
          globalSetup: ["test/db/global-setup.ts"],
          setupFiles: ["test/routes/setup.ts", "test/env-setup.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
      {
        extends: true,
        test: {
          name: "security",
          include: ["test/security/**/*.test.ts"],
          environment: "node",
          globalSetup: ["test/db/global-setup.ts"],
          setupFiles: ["test/routes/setup.ts", "test/env-setup.ts"],
          fileParallelism: false,
          testTimeout: 30_000,
        },
      },
    ],
  },
});
