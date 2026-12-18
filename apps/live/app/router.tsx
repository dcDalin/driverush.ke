import { createBrowserRouter, type RouteObject } from "react-router";

import { requireSignedIn } from "./lib/auth";
import { RootError, RootLayout, RootLoading } from "./root";

/**
 * Every route of the app (docs/live/architecture.md, The browser app). The
 * root's loader is the wall: everyone is signed in with a finished profile
 * (`lib/auth.ts`). Each page is a module under `routes/`, loaded when it is
 * first visited (`lazy`), exporting its `loader` and `Component` as a
 * framework route module would.
 */
export const routes: RouteObject[] = [
  {
    id: "root",
    path: "/",
    // The wall: the signed-in person and the settings, for every page.
    loader: ({ request }) => requireSignedIn(request),
    Component: RootLayout,
    ErrorBoundary: RootError,
    HydrateFallback: RootLoading,
    children: [
      { index: true, lazy: () => import("./routes/classes") },
      { path: "c/:classId", lazy: () => import("./routes/class") },
      { path: "c/:classId/replay", lazy: () => import("./routes/replay") },
      { path: "*", lazy: () => import("./routes/not-found") },
    ],
  },
];

export const router = createBrowserRouter(routes);
