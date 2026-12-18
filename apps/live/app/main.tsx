/**
 * live.driverush.ke runs in the browser only (docs/live/overview.md): React
 * Router in data mode (`createBrowserRouter`), its loaders and actions
 * client-side. Cloudflare's Vite plugin does not support React Router's
 * framework SPA mode (`ssr: false`), so the app is plain Vite with the
 * Worker (worker/index.ts) beside it.
 */
import "./app.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router/dom";

import { router } from "./router";

const root = document.getElementById("root");
if (!root) throw new Error("No #root in index.html.");

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
