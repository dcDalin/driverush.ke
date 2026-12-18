import { createBrowserRouter, type RouteObject } from "react-router";

import { RootError, RootLayout, RootLoading } from "./root";

/**
 * Every route of the app. Each page is a module under `routes/`, loaded
 * when it is first visited (`lazy`), exporting its `loader` and `Component`
 * as a framework route module would.
 */
export const routes: RouteObject[] = [
  {
    path: "/",
    Component: RootLayout,
    ErrorBoundary: RootError,
    HydrateFallback: RootLoading,
    children: [{ index: true, lazy: () => import("./routes/home") }],
  },
];

export const router = createBrowserRouter(routes);
