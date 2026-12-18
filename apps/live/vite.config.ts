import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The live app (docs/live/): a single-page React app, and Cloudflare's
// plugin running the Worker (worker/index.ts, cloudflare.config.ts) in
// workerd beside it, in dev and in `vite preview`, as it runs on Cloudflare.
export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  resolve: { tsconfigPaths: true },
  server: { port: 5770, strictPort: true },
  preview: { port: 5771, strictPort: true },
});
