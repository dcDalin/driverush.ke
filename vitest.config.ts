import { defineConfig } from "vitest/config";

// The repo's own tests: scripts/ (the schema's house rules). Each app and
// package runs its own (`turbo test`).
export default defineConfig({
  test: {
    include: ["scripts/**/*.test.ts"],
    environment: "node",
  },
});
