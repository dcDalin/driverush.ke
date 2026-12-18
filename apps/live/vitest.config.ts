import { defineConfig } from "vitest/config";

// Kept apart from vite.config.ts so neither the React Router nor the
// Cloudflare plugin loads under test.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["app/**/*.test.{ts,tsx}", "worker/**/*.test.ts"],
    environment: "node",
  },
});
